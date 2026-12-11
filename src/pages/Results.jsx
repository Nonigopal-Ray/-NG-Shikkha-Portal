import { useEffect, useMemo, useState } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { useRoster } from '@/hooks/useRoster';
import { ClassSelect, Field, Msg } from '@/components/ui';
import { fetchAll } from '@/utils/helpers';
import { buildResult } from '@/utils/ranking';

/** Class result sheet: pick tests → totals, percentage, grade and rank → A4 PDF / print. */
export default function Results() {
  const { institution } = useAuth();
  const [cls, setCls] = useState(Number(localStorage.getItem('ngsp_cls')) || 1);
  const { students } = useRoster(cls);
  const [tests, setTests] = useState([]);
  const [picked, setPicked] = useState([]);
  const [marks, setMarks] = useState([]);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      setPicked([]); setMarks([]); setMsg(null);
      const { data, error } = await supabase.from('class_tests').select('*').eq('class_no', cls).order('test_date');
      if (error) return setMsg({ type: 'error', text: `টেস্ট তালিকা লোড হয়নি (অনলাইন লাগবে): ${error.message}` });
      setTests(data || []);
    })();
  }, [cls]);

  useEffect(() => {
    (async () => {
      if (!picked.length) return setMarks([]);
      try {
        setMarks(await fetchAll(() => supabase.from('marks').select('class_test_id,student_id,marks_obtained,is_absent').in('class_test_id', picked)));
      } catch (e) { setMsg({ type: 'error', text: e.message }); }
    })();
  }, [picked]);

  const chosen = useMemo(() => tests.filter((t) => picked.includes(t.id)), [tests, picked]);
  const result = useMemo(() => buildResult(students, chosen, marks), [students, chosen, marks]);
  const pdfOpts = () => ({
    institution, className: `শ্রেণি ${cls}`, fileTag: `class-${cls}`, tests: chosen,
    rows: result.rows, fullTotal: result.fullTotal, preparedBy: institution?.result_prepared_by,
  });

  const run = async (fn) => {
    setBusy(true); setMsg(null);
    try { const mod = await import('@/utils/pdfResult'); await mod[fn](pdfOpts()); }
    catch (e) { setMsg({ type: 'error', text: e.message }); }
    setBusy(false);
  };

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold print:hidden">ফলাফল ও র‍্যাংক</h1>
      <div className="card space-y-3 print:hidden">
        <Field label="শ্রেণি"><div className="max-w-xs"><ClassSelect value={cls} onChange={(v) => { setCls(v); localStorage.setItem('ngsp_cls', v); }} /></div></Field>
        <div>
          <span className="label">যে টেস্টগুলো ফলাফলে ধরবেন</span>
          <div className="flex flex-wrap gap-2">
            {tests.map((t) => (
              <label key={t.id} className={`cursor-pointer rounded-lg border px-2 py-1 text-sm ${picked.includes(t.id) ? 'border-brand-500 bg-brand-50' : 'bg-white'}`}>
                <input type="checkbox" className="mr-1" checked={picked.includes(t.id)}
                  onChange={(e) => setPicked(e.target.checked ? [...picked, t.id] : picked.filter((x) => x !== t.id))} />
                {t.subject} · {t.title} ({t.full_marks})
              </label>
            ))}
            {!tests.length && <span className="text-sm text-slate-500">এই শ্রেণির কোনো টেস্ট নেই।</span>}
          </div>
        </div>
        <Msg msg={msg} />
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={busy || !chosen.length} onClick={() => run('downloadResultPdf')}><Download className="h-4 w-4" /> PDF ডাউনলোড</button>
          <button className="btn btn-ghost" disabled={busy || !chosen.length} onClick={() => run('openResultPdf')}><FileText className="h-4 w-4" /> PDF খুলে প্রিন্ট</button>
          <button className="btn btn-ghost" disabled={!chosen.length} onClick={() => window.print()}><Printer className="h-4 w-4" /> ব্রাউজার প্রিন্ট</button>
        </div>
      </div>

      {chosen.length > 0 && (
        <div className="print-area card overflow-x-auto p-3">
          <div className="mb-2 text-center">
            <div className="text-base font-bold">{institution?.name}</div>
            <div className="text-xs">EIIN: {institution?.eiin}</div>
            <div className="text-sm font-semibold">শ্রেণি {cls} — ফলাফল পত্র (পূর্ণমান {result.fullTotal})</div>
          </div>
          <table className="w-full border-collapse text-center text-xs">
            <thead><tr className="bg-slate-100">
              <th className="border px-1 py-1">Rank</th><th className="border px-1">Roll</th><th className="border px-1 text-left">নাম</th>
              {chosen.map((t) => <th key={t.id} className="border px-1">{t.subject}<br /><span className="font-normal">({t.full_marks})</span></th>)}
              <th className="border px-1">মোট</th><th className="border px-1">%</th><th className="border px-1">Grade</th>
            </tr></thead>
            <tbody>
              {result.rows.map((r) => (
                <tr key={r.id}>
                  <td className="border px-1 font-semibold">{r.rank}</td><td className="border px-1">{r.roll}</td><td className="border px-1 text-left">{r.name}</td>
                  {r.per.map((p, i) => <td key={i} className="border px-1">{p.absent ? 'Abs' : p.value ?? '-'}</td>)}
                  <td className="border px-1 font-semibold">{r.total}</td><td className="border px-1">{r.pct.toFixed(1)}</td>
                  <td className={`border px-1 font-semibold ${r.grade === 'F' ? 'text-red-600' : ''}`}>{r.grade}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs font-medium">Result Prepared By: {institution?.result_prepared_by}</p>
          <p className="mt-1 text-center text-[10px] text-slate-500">Developed by Nonigopal Ray</p>
        </div>
      )}
    </div>
  );
}
