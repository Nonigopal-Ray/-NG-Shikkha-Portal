import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useRoster } from '@/hooks/useRoster';
import { ClassSelect, Field, ShiftSelect, Spinner } from '@/components/ui';
import { STATUS, bn, defaultShift, fetchAll, todayStr } from '@/utils/helpers';

/** Monthly attendance register: students × days grid for one class and shift. */
export default function MonthlyRegister() {
  const [cls, setCls] = useState(Number(localStorage.getItem('ngsp_cls')) || 1);
  const [shift, setShift] = useState(defaultShift());
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const { students } = useRoster(cls);
  const [cells, setCells] = useState(null);
  const [error, setError] = useState('');

  const [y, m] = month.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();

  useEffect(() => {
    (async () => {
      setCells(null); setError('');
      try {
        const rows = await fetchAll(() => supabase.from('attendance')
          .select('student_id,attendance_date,status')
          .eq('class_no', cls).eq('shift', shift)
          .gte('attendance_date', `${month}-01`).lte('attendance_date', `${month}-${String(days).padStart(2, '0')}`));
        setCells(new Map(rows.map((r) => [`${r.student_id}|${r.attendance_date}`, r.status])));
      } catch (e) { setError(`লোড করা যায়নি (অনলাইন লাগবে): ${e.message}`); setCells(new Map()); }
    })();
  }, [cls, shift, month, days]);

  const dayKey = (d) => `${month}-${String(d).padStart(2, '0')}`;
  const isFriday = (d) => new Date(y, m - 1, d).getDay() === 5;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between print:hidden">
        <h1 className="text-lg font-bold">মাসিক রেজিস্টার</h1>
        <button className="btn btn-ghost" onClick={() => window.print()}><Printer className="h-4 w-4" /> প্রিন্ট</button>
      </div>
      <div className="card grid gap-3 sm:grid-cols-3 print:hidden">
        <Field label="মাস"><input type="month" className="input" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
        <Field label="শ্রেণি"><ClassSelect value={cls} onChange={(v) => { setCls(v); localStorage.setItem('ngsp_cls', v); }} /></Field>
        <Field label="শিফট"><ShiftSelect value={shift} onChange={setShift} /></Field>
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {!cells ? <Spinner /> : (
        <div className="print-area card overflow-x-auto p-2">
          <table className="w-full border-collapse text-center text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="border px-1 py-1">রোল</th>
                <th className="min-w-[8rem] border px-1 text-left">নাম</th>
                {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
                  <th key={d} className={`border px-1 ${isFriday(d) ? 'bg-slate-200' : ''}`}>{bn(d)}</th>
                ))}
                <th className="border px-1">উ</th><th className="border px-1">অ</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => {
                let p = 0, a = 0;
                const tds = Array.from({ length: days }, (_, i) => i + 1).map((d) => {
                  const st = cells.get(`${s.id}|${dayKey(d)}`);
                  if (st === 'present' || st === 'late') p++;
                  if (st === 'absent') a++;
                  return (
                    <td key={d} className={`border px-0.5 ${isFriday(d) ? 'bg-slate-100' : ''} ${st === 'absent' ? 'font-bold text-red-600' : ''}`}>
                      {st ? STATUS[st].short : ''}
                    </td>
                  );
                });
                return (
                  <tr key={s.id}>
                    <td className="border px-1">{bn(s.current_roll)}</td>
                    <td className="border px-1 text-left">{s.name}</td>
                    {tds}
                    <td className="border px-1 font-semibold">{bn(p)}</td>
                    <td className="border px-1 font-semibold text-red-600">{bn(a)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-[10px] text-slate-500">উ = উপস্থিত, অ = অনুপস্থিত, দে = দেরি (উপস্থিত গণ্য), ছু = ছুটি। ধূসর কলাম = শুক্রবার।</p>
        </div>
      )}
    </div>
  );
}
