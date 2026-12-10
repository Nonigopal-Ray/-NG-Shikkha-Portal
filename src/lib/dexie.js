/**
 * Offline-first storage (IndexedDB via Dexie) + sync to Supabase.
 *
 * Flow
 *   1. Reference data (student roster, class tests) is pulled from Supabase and cached.
 *   2. Attendance / marks are always written to IndexedDB first (instant, works offline)
 *      and queued in `outbox`.
 *   3. syncOutbox() upserts queued rows to Supabase when online. Natural-key upserts
 *      make retries idempotent (no duplicates), and a newer edit to the same
 *      student/date or student/test simply replaces the queued one.
 */
import Dexie from 'dexie';
import { supabase } from './supabase';

export const db = new Dexie('ng_shikkha_portal');

db.version(1).stores({
  // cached reference data (read-only on the client)
  roster:     'id, institution_id, current_class, [current_class+current_roll]',
  classTests: 'id, institution_id, class_no, test_date',
  // locally saved work (compound primary keys = same natural keys as the server)
  attendance: '[student_id+attendance_date+shift], institution_id, class_no, attendance_date',
  marks:      '[class_test_id+student_id], class_test_id, student_id',
  // pending uploads: one row per natural key, newest edit wins
  outbox:     'key, table, createdAt',
  // misc: last pull time, etc.
  meta:       'key',
});

/** Tables that can be written offline and how Supabase de-duplicates them. */
const SYNCABLE = {
  attendance: {
    onConflict: 'student_id,attendance_date,shift',
    keyOf: (r) => `attendance:${r.student_id}:${r.attendance_date}:${r.shift}`,
  },
  marks: {
    onConflict: 'class_test_id,student_id',
    keyOf: (r) => `marks:${r.class_test_id}:${r.student_id}`,
  },
};

const BATCH_SIZE = 100;

/* ------------------------------------------------------------------ */
/* Writing (offline-safe)                                              */
/* ------------------------------------------------------------------ */

/**
 * Save a row locally and queue it for upload.
 * @param {'attendance'|'marks'} table
 * @param {object} row  must include institution_id and the natural-key fields
 *   attendance: { institution_id, student_id, class_no, attendance_date, shift, status, marked_by, marked_at }
 *   marks:      { institution_id, class_test_id, student_id, marks_obtained, is_absent?, entered_by? }
 */
export async function saveOffline(table, row) {
  const cfg = SYNCABLE[table];
  if (!cfg) throw new Error(`Table "${table}" is not syncable`);

  await db.transaction('rw', db[table], db.outbox, async () => {
    await db[table].put(row);
    await db.outbox.put({
      key: cfg.keyOf(row),
      table,
      row,
      createdAt: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, // revision tag
      attempts: 0,
      lastError: null,
    });
  });

  // try right away; silently stays queued if offline/failing
  syncOutbox().catch(() => {});
}

export const pendingCount = () => db.outbox.count();

/* ------------------------------------------------------------------ */
/* Upload queue -> Supabase                                            */
/* ------------------------------------------------------------------ */

let syncing = false;

/** Upload everything in the outbox. Returns { synced, failed, remaining }. */
export async function syncOutbox() {
  if (syncing || typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, failed: 0, remaining: await db.outbox.count() };
  }
  syncing = true;
  let synced = 0;
  let failed = 0;

  try {
    for (const table of Object.keys(SYNCABLE)) {
      const items = await db.outbox.where('table').equals(table).toArray();

      for (let i = 0; i < items.length; i += BATCH_SIZE) {
        const batch = items.slice(i, i + BATCH_SIZE);
        const { error } = await supabase
          .from(table)
          .upsert(batch.map((b) => b.row), { onConflict: SYNCABLE[table].onConflict, defaultToNull: false });

        if (error) {
          failed += batch.length;
          await db.transaction('rw', db.outbox, async () => {
            for (const b of batch) {
              const cur = await db.outbox.get(b.key);
              if (cur) await db.outbox.update(b.key, { attempts: cur.attempts + 1, lastError: error.message });
            }
          });
          continue;
        }

        // Remove only entries that were NOT edited again while uploading.
        await db.transaction('rw', db.outbox, async () => {
          for (const b of batch) {
            const cur = await db.outbox.get(b.key);
            if (cur && cur.createdAt === b.createdAt) await db.outbox.delete(b.key);
          }
        });
        synced += batch.length;
      }
    }
  } finally {
    syncing = false;
  }
  return { synced, failed, remaining: await db.outbox.count() };
}

/* ------------------------------------------------------------------ */
/* Download reference data <- Supabase                                 */
/* ------------------------------------------------------------------ */

/** Cache the teacher-safe roster (view `student_roster`, already scoped by RLS to my institution). */
export async function pullRoster() {
  const { data, error } = await supabase.from('student_roster').select('*');
  if (error) throw error;
  await db.transaction('rw', db.roster, db.meta, async () => {
    await db.roster.clear();
    await db.roster.bulkPut(data);
    await db.meta.put({ key: 'rosterPulledAt', value: new Date().toISOString() });
  });
  return data.length;
}

/** Cache class tests (last 180 days). */
export async function pullClassTests() {
  const since = new Date(Date.now() - 180 * 864e5).toISOString().slice(0, 10);
  const { data, error } = await supabase.from('class_tests').select('*').gte('test_date', since);
  if (error) throw error;
  await db.transaction('rw', db.classTests, db.meta, async () => {
    await db.classTests.clear();
    await db.classTests.bulkPut(data);
    await db.meta.put({ key: 'testsPulledAt', value: new Date().toISOString() });
  });
  return data.length;
}

/** Upload pending work first, then refresh reference data. Call after login. */
export async function fullSync() {
  const up = await syncOutbox();
  await Promise.all([pullRoster(), pullClassTests()]);
  return up;
}

/* ------------------------------------------------------------------ */
/* Auto sync + cleanup                                                 */
/* ------------------------------------------------------------------ */

/** Sync when the browser comes online, the tab becomes visible, and every 30s. Returns a stop function. */
export function startAutoSync(intervalMs = 30000) {
  const run = () => syncOutbox().catch(() => {});
  const onVisible = () => document.visibilityState === 'visible' && run();

  window.addEventListener('online', run);
  document.addEventListener('visibilitychange', onVisible);
  const timer = setInterval(run, intervalMs);
  run();

  return () => {
    window.removeEventListener('online', run);
    document.removeEventListener('visibilitychange', onVisible);
    clearInterval(timer);
  };
}

/**
 * Wipe all cached data. Call on sign-out so a shared phone/computer never
 * leaves one user's student data for the next. (Pending outbox rows are lost,
 * so call syncOutbox() first and warn the user if pendingCount() > 0.)
 */
export async function clearOfflineData() {
  await Promise.all(db.tables.map((t) => t.clear()));
}
