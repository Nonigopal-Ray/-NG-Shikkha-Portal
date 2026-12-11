import { useEffect, useState } from 'react';
import { Plus, Save } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { db, pullClassTests, saveOffline } from '@/lib/dexie';
import { useRoster } from '@/hooks/useRoster';
import { ClassSelect, Field, Msg } from '@/components/ui';
import { bn, todayStr } from '@/utils/helpers';
import { rankStudents } from '@/utils/ranking';

/** Class test marks entry. Works offline: rows are saved to IndexedDB and synced when online. */
export default function MarksEntry() {
  const { profile } = useAuth();
  const [cls, setCls] = useState(Number(localStorage.getItem('ngsp_cls')) || 1);
  const { students } = useRoster(cls);
  const [tests, setTests] = useState([]);
  const [testId, setTestId] = useState('');
  const [vals, setVals] = useState({});   // student_id -> { m: '12', a: false }
  const [saved, setSaved] = useState({});
  const [newTest, setNewTest] = useState(null);
  const [msg, setMsg] = useState(null);

  const loadTests = async (pick) => {
    if (navigator.onLine) { try { await pullClassTests(); } catch { /* offline */ } }
    const t = await db.classTests.where('class_no').equals(cls).toArray();
    t.sort((a, b) => b.test_date.localeCompare(a.test_date));
    setTests(t);
    setTestId(pick || t[0]?.id || '');
  };
  useEffect(() => { loadTests(); /* eslint-disable-next-line */ }, [cls]);

  const test = tests.find((t) => t.id === testId);

  useEffect(() => {
    (async () => {
      if (!testId) { setVals({}); setSaved({}); return; }
      if (navigator.onLine) {
        const { data } = await supabase.from('marks').select('*').eq('class_test_id', testId);
        for (const r of data || []) {
          if (!(await db.outbox.get(`marks:${r.class_test_id}:${r.student_id}`))) await db.marks.put(r);
        }
      }
      const rows = await db.marks.where('class_test_id').equals(testId).toArray();
      const map = Object.fromEntries(rows.map((r) => [r.student_id, { m: r.marks_obtained ?? '', a: !!r.is_absent }]));
      setVals(map); setSaved(map);
    })();
  }, [testId]);

  const get = (id) => vals[id] ?? { m: '', a: false };
  const set = (id, patch) => setVals({ ...vals, [id]: { ...get(id), ...patch } });
  const differs = (id) => JSON.stringify(get(id)) !== JSON.stringify(saved[id] ?? { m: '', a: false });

  const save = async () => {
    const dirty = students.filter((s) => differs(s.id));
    for (const s of dirty) {
      const { m, a } = get(s.id);
      if (!a && m !== '' && (Number(m) < 0 || Number(m) > Number(test.full_marks))) {
        return setMsg({ type: 'error', text: `রোল ${s.current_roll}: নম্বর ০ থেকে ${test.full_marks} এর মধ্যে হতে হবে।` });
      }
    }
    for (const s of dirty) {
      const { m, a } = get(s.id);
      await saveOffline('marks', {
        institution_id: profile.institution_id,
        class_test_id: testId,
        student_id: s.id,
        marks_obtained: a || m === '' ? null : Number(m),
        is_absent: a,
        entered_by: profile.id,
      });
    }
    setSaved(vals);
    setMsg({ type: 'ok', text: `${bn(dirty.length)} জনের নম্বর সংরক্ষিত (অফলাইন হলে নেট এলে সিঙ্ক হবে)।` });
  };

  const createTest = async (e) => {
    e.preventDefault();
    const { data, error } = await supabase.from('class_tests').insert({
      institution_id: profile.institution_id, class_no: cls, created_by: profile.id,
      subject: newTest.subject, title: newTest.title, test_date: newTest.test_date, full_marks: Number(newTest.full_marks),
    }).select().single();
    if (error) return setMsg({ type: 'error', text: `টেস্ট তৈরি করতে অনলাইন লাগবে: ${error.message}` });
    setNewTest(null);
    loadTests(data.id);
  };

  // live ranking among students whose marks are already entered
  const ranked = rankStudents(students.filter((s) => get(s.id).a || get(s.id).m !== '')
    .map((s) => ({ id: s.id, roll: s.current_roll, name: s.name, total: get(s.id).a ? 0 : Number(get(s.id).m) })));
  const rankOf = Object.fromEntries(ranked.map((r) => [r.id, r.rank]));

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-bold">ক্লাস টেস্ট — নম্বর এন্ট্রি</h1>
      <div className="card grid gap-3 sm:grid-cols-3">
        <Field label="শ্রেণি"><ClassSelect value={cls} onChange={(v) => { setCls(v); localStorage.setItem('ngsp_cls', v); }} /></Field>
        <Field label="টেস্ট" className="sm:col-span-2">
          <div className="flex gap-2">
            <select className="input" value={testId} onChange={(e) => setTestId(e.target.value)}>
              {!tests.length && <option value="">কোনো টেস্ট নেই</option>}
              {tests.map((t) => <option key={t.id} value={t.id}>{t.test_date} · {t.subject} · {t.title} ({t.full_marks})</option>)}
            </select>
            <button className="btn btn-ghost" onClick={() => setNewTest({ subject: '', title: '', test_date: todayStr(), full_marks: 20 })}><Plus className="h-4 w-4" />নতুন</button>
          </div>
        </Field>
      </div>

      {newTest && (
        <form onSubmit={createTest} className="card grid gap-3 sm:grid-cols-5">
          <Field label="বিষয়"><input className="input" required value={newTest.subject} onChange={(e) => setNewTest({ ...newTest, subject: e.target.value })} /></Field>
          <Field label="টেস্টের নাম"><input className="input" required placeholder="ক্লাস টেস্ট ১" value={newTest.title} onChange={(e) => setNewTest({ ...newTest, title: e.target.value })} /></Field>
          <Field label="তারিখ"><input type="date" className="input" required value={newTest.test_date} onChange={(e) => setNewTest({ ...newTest, test_date: e.target.value })} /></Field>
          <Field label="পূর্ণমান"><input type="number" min="1" className="input" required value={newTest.full_marks} onChange={(e) => setNewTest({ ...newTest, full_marks: e.target.value })} /></Field>
          <div className="flex items-end gap-2"><button className="btn btn-primary">তৈরি</button><button type="button" className="btn btn-ghost" onClick={() => setNewTest(null)}>বাতিল</button></div>
        </form>
      )}

      {test && (
        <div className="card divide-y p-0">
          {students.map((s) => {
            const v = get(s.id);
            return (
              <div key={s.id} className="flex items-center gap-3 px-3 py-2">
                <span className="w-8 text-right text-sm font-semibold text-slate-500">{bn(s.current_roll)}</span>
                <span className="flex-1 text-sm">{s.name}</span>
                <span className="w-10 text-center text-xs text-slate-400">{rankOf[s.id] ? `#${bn(rankOf[s.id])}` : ''}</span>
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={v.a} onChange={(e) => set(s.id, { a: e.target.checked, m: e.target.checked ? '' : v.m })} />অনুপস্থিত</label>
                <input type="number" inputMode="decimal" min="0" max={test.full_marks} step="0.5" disabled={v.a}
                  className="input !w-20 text-center" value={v.m} onChange={(e) => set(s.id, { m: e.target.value })} />
              </div>
            );
          })}
        </div>
      )}
      <Msg msg={msg} />
      {test && <button className="btn btn-primary" onClick={save}><Save className="h-4 w-4" /> সংরক্ষণ</button>}
    </div>
  );
}
