export const TZ = 'Asia/Dhaka';

/** YYYY-MM-DD in Dhaka time */
export const todayStr = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);

const DAY_IDX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** { day: 0-6 (0=Sunday), minutes: minutes since midnight } in Dhaka time */
export function dhakaNow(d = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(d).map((x) => [x.type, x.value])
  );
  return { day: DAY_IDX[p.weekday], minutes: Number(p.hour) * 60 + Number(p.minute) };
}

export const toMin = (t) => { const [h, m] = t.split(':'); return Number(h) * 60 + Number(m); };
export const hhmm = (t) => t.slice(0, 5);

export const defaultShift = () => (dhakaNow().minutes < 12 * 60 ? 'morning' : 'afternoon');

const BN = '০১২৩৪৫৬৭৮৯';
export const bn = (v) => String(v).replace(/\d/g, (d) => BN[d]);

export const DAYS_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
export const SHIFTS = { morning: 'সকাল', afternoon: 'বিকাল' };
export const STATUS = {
  present: { label: 'উপস্থিত', short: 'উ', cls: 'bg-green-100 text-green-800 border-green-300' },
  absent:  { label: 'অনুপস্থিত', short: 'অ', cls: 'bg-red-100 text-red-800 border-red-300' },
  late:    { label: 'দেরি', short: 'দে', cls: 'bg-amber-100 text-amber-800 border-amber-300' },
  leave:   { label: 'ছুটি', short: 'ছু', cls: 'bg-sky-100 text-sky-800 border-sky-300' },
};
export const STATUS_ORDER = ['present', 'absent', 'late', 'leave'];

/** Teachers cannot change attendance 2 hours after first marking (server enforces too). Head/admin never locked. */
export const LOCK_MS = 2 * 60 * 60 * 1000;
export const isLocked = (row, role) =>
  role === 'teacher' && !!row?.marked_at && Date.now() - new Date(row.marked_at).getTime() > LOCK_MS;
export const lockMinutesLeft = (row) =>
  row?.marked_at ? Math.max(0, Math.ceil((LOCK_MS - (Date.now() - new Date(row.marked_at).getTime())) / 60000)) : null;

/** Bangladesh GPA scale by percentage */
export function gradeOf(pct) {
  if (pct >= 80) return { g: 'A+', gp: 5 };
  if (pct >= 70) return { g: 'A', gp: 4 };
  if (pct >= 60) return { g: 'A-', gp: 3.5 };
  if (pct >= 50) return { g: 'B', gp: 3 };
  if (pct >= 40) return { g: 'C', gp: 2 };
  if (pct >= 33) return { g: 'D', gp: 1 };
  return { g: 'F', gp: 0 };
}

/** Fetch every row of a Supabase query (default API limit is 1000 rows per request). */
export async function fetchAll(build) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build().range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}
