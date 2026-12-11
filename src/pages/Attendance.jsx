import { useCallback, useEffect, useState } from 'react';
import { Lock, Save } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { db, saveOffline } from '@/lib/dexie';
import { useRoster } from '@/hooks/useRoster';
import { ClassSelect, Field, Msg, ShiftSelect, Spinner } from '@/components/ui';
import { STATUS, STATUS_ORDER, bn, defaultShift, isLocked, lockMinutesLeft, todayStr } from '@/utils/helpers';

/** হাজিরা খাতা: per class, per shift (সকাল/বিকাল). Teachers are locked out 2 hours after first marking. */
export default function Attendance() {
  const { profile, role } = useAuth();
  const [date, setDate] = useState(todayStr());
  const [cls, setCls] = useState(Number(localStorage.getItem('ngsp_cls')) || 1);
  const [shift, setShift] = useState(defaultShift());
  const { students, loading } = useRoster(cls);
  const list = students.filter((s) => !s.exclude_from_attendance); // temporarily removed students stay hidden
  const [existing, setExisting] = useState({}); // student_id -> saved row
  const [draft, setDraft] = useState({});       // student_id -> status
  const [msg, setMsg] = useState(null);
  const [, setTick] = useState(0);

  const loadExisting = useCallback(async () => {
    if (navigator.onLine) {
      const { data } = await supabase.from('attendance').select('*')
        .eq('attendance_date', date).eq('class_no', cls).eq('shift', shift);
      for (const r of data || []) {
        const queued = await db.outbox.get(`attendance:${r.student_id}:${r.attendance_date}:${r.shift}`);
        if (!queued) await db.attendance.put(r);
      }
    }
    const rows = await db.attendance.where('attendance_date').equals(date)
      .filter((r) => r.class_no === cls && r.shift === shift).toArray();
    const map = Object.fromEntries(rows.map((r) => [r.student_id, r]));
    setExisting(map);
    setDraft(Object.fromEntries(Object.entries(map).map(([k, r]) => [k, r.status])));
  }, [date, cls, shift]);

  useEffect(() => { loadExisting(); }, [loadExisting]);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 30000); return () => clearInterval(t); }, []); // refresh lock timers

  const statusOf = (id) => draft[id] ?? 'present';
  const cycle = (id) => {
    const i = STATUS_ORDER.indexOf(statusOf(id));
    setDraft({ ...draft, [id]: STATUS_ORDER[(i + 1) % STATUS_ORDER.length] });
  };

  const changed = list.filter((s) => {
    const ex = existing[s.id];
    return !isLocked(ex, role) && (!ex || ex.status !== statusOf(s.id));
  });

  const save = async () => {
    for (const s of changed) {
      const ex = existing[s.id];
      await saveOffline('attendance', {
        institution_id: profile.institution_id,
        student_id: s.id,
        class_no: cls,
        attendance_date: date,
        shift,
        status: statusOf(s.id),
        marked_by: profile.id,
        marked_at: ex?.marked_at ?? new Date().toISOString(),
      });
    }
    setMsg({ type: 'ok', text: `${bn(changed.length)} জনের হাজিরা সংরক্ষিত (অফলাইন হলে নেট এলে সিঙ্ক হবে)।` });
    loadExisting();
  };

  const count = (st) => list.filter((s) => statusOf(s.id) === st).length;

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold">হাজিরা খাতা</h1>
      <div className="card grid gap-3 sm:grid-cols-4">
        <Field label="তারিখ"><input type="date" className="input" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="শ্রেণি"><ClassSelect value={cls} onChange={(v) => { setCls(v); localStorage.setItem('ngsp_cls', v); }} /></Field>
        <Field label="শিফট"><ShiftSelect value={shift} onChange={setShift} /></Field>
        <div className="flex items-end gap-1 text-xs">
          <span className="rounded bg-green-100 px-2 py-1">উ {bn(count('present'))}</span>
          <span className="rounded bg-red-100 px-2 py-1">অ {bn(count('absent'))}</span>
          <span className="rounded bg-amber-100 px-2 py-1">দে {bn(count('late'))}</span>
          <span className="rounded bg-sky-100 px-2 py-1">ছু {bn(count('leave'))}</span>
        </div>
      </div>

      <p className="text-xs text-slate-500">নামের পাশের বোতামে ট্যাপ করলে অবস্থা বদলাবে: উপস্থিত → অনুপস্থিত → দেরি → ছুটি। শুধু অনুপস্থিতদের ট্যাপ করে সংরক্ষণ চাপুন।</p>

      {loading ? <Spinner /> : !list.length ? (
        <p className="card text-sm text-slate-500">এই শ্রেণিতে কোনো শিক্ষার্থী নেই (বা তালিকা এখনো ডাউনলোড হয়নি — অনলাইনে ড্যাশবোর্ড থেকে "সিঙ্ক" চাপুন)।</p>
      ) : (
        <div className="card divide-y p-0">
          {list.map((s) => {
            const ex = existing[s.id];
            const locked = isLocked(ex, role);
            const st = STATUS[statusOf(s.id)];
            return (
              <div key={s.id} className="flex items-center gap-3 px-3 py-2">
                <span className="w-8 text-right text-sm font-semibold text-slate-500">{bn(s.current_roll)}</span>
                <span className="flex-1 text-sm">{s.name}</span>
                {locked && <span className="flex items-center gap-1 text-xs text-slate-400"><Lock className="h-3 w-3" />লক</span>}
                {!locked && ex && role === 'teacher' && <span className="text-[10px] text-slate-400">{bn(lockMinutesLeft(ex))} মি. বাকি</span>}
                <button disabled={locked} onClick={() => cycle(s.id)}
                  className={`min-w-[4.5rem] rounded-lg border px-2 py-1 text-sm font-medium disabled:opacity-60 ${st.cls}`}>
                  {st.label}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <Msg msg={msg} />
      <button className="btn btn-primary" onClick={save} disabled={!changed.length}>
        <Save className="h-4 w-4" /> সংরক্ষণ ({bn(changed.length)})
      </button>
    </div>
  );
}
