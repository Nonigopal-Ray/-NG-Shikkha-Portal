import { useCallback, useEffect, useState } from 'react';
import { Phone } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { db } from '@/lib/dexie';
import { Field, Msg, Spinner } from '@/components/ui';
import { SHIFTS, bn, fetchAll, todayStr } from '@/utils/helpers';

/** Absentee call tracker. Teachers see name/roll only; the guardian phone number is visible to the head. */
export default function CallTracker() {
  const { role } = useAuth();
  const [date, setDate] = useState(todayStr());
  const [rows, setRows] = useState(null);
  const [people, setPeople] = useState({});
  const [filter, setFilter] = useState('pending');
  const [msg, setMsg] = useState(null);

  const load = useCallback(async () => {
    setRows(null);
    try {
      const abs = await fetchAll(() => supabase.from('attendance').select('*')
        .eq('attendance_date', date).eq('status', 'absent').order('class_no'));
      const ids = [...new Set(abs.map((r) => r.student_id))];
      let map = {};
      if (role === 'head' && ids.length) {
        const { data } = await supabase.from('students')
          .select('id,name,current_roll,current_class,guardian_phone').in('id', ids);
        map = Object.fromEntries((data || []).map((s) => [s.id, s]));
      } else {
        const got = await db.roster.bulkGet(ids);
        map = Object.fromEntries(got.filter(Boolean).map((s) => [s.id, s]));
      }
      setPeople(map);
      setRows(abs.sort((a, b) => (map[a.student_id]?.current_class - map[b.student_id]?.current_class) || (map[a.student_id]?.current_roll - map[b.student_id]?.current_roll)));
    } catch (e) { setMsg({ type: 'error', text: `লোড করা যায়নি (অনলাইন লাগবে): ${e.message}` }); setRows([]); }
  }, [date, role]);
  useEffect(() => { load(); }, [load]);

  const patch = async (row, change) => {
    const { error } = await supabase.from('attendance').update(change).eq('id', row.id);
    if (error) return setMsg({ type: 'error', text: error.message });
    setRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, ...change } : r)));
  };

  if (!rows) return <Spinner />;
  const done = rows.filter((r) => r.absent_called).length;
  const shown = rows.filter((r) => filter === 'all' || (filter === 'done' ? r.absent_called : !r.absent_called));

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold">অনুপস্থিতের কল ট্র্যাকার</h1>
      <div className="card flex flex-wrap items-end gap-3">
        <Field label="তারিখ"><input type="date" className="input" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} /></Field>
        <div className="flex gap-1">
          {[['pending', 'বাকি'], ['done', 'কল হয়েছে'], ['all', 'সব']].map(([k, v]) => (
            <button key={k} onClick={() => setFilter(k)} className={`btn ${filter === k ? 'btn-primary' : 'btn-ghost'}`}>{v}</button>
          ))}
        </div>
        <span className="ml-auto text-sm text-slate-500">কল হয়েছে {bn(done)}/{bn(rows.length)}</span>
      </div>
      <Msg msg={msg} />
      {!shown.length ? <p className="card text-sm text-slate-500">কোনো তথ্য নেই।</p> : (
        <div className="card divide-y p-0">
          {shown.map((r) => {
            const p = people[r.student_id];
            return (
              <div key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <input type="checkbox" className="h-5 w-5" checked={r.absent_called} onChange={(e) => patch(r, { absent_called: e.target.checked })} />
                <div className="min-w-[10rem] flex-1">
                  <div className="text-sm font-medium">{p?.name || 'অজানা'} <span className="text-xs text-slate-500">· শ্রেণি {bn(p?.current_class ?? r.class_no)} · রোল {bn(p?.current_roll ?? '-')} · {SHIFTS[r.shift]}</span></div>
                  {p?.guardian_phone && <a href={`tel:${p.guardian_phone}`} className="inline-flex items-center gap-1 text-xs text-brand-600"><Phone className="h-3 w-3" />{p.guardian_phone}</a>}
                </div>
                <input className="input max-w-xs !py-1" placeholder="নোট (যেমন: অসুস্থ, ২ দিন আসবে না)" defaultValue={r.call_note || ''}
                  onBlur={(e) => e.target.value !== (r.call_note || '') && patch(r, { call_note: e.target.value })} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
