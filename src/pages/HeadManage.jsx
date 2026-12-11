import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { pullRoster } from '@/lib/dexie';
import { Field, Msg } from '@/components/ui';
import { DAYS_BN, bn, hhmm, todayStr } from '@/utils/helpers';

const TABS = [['students', 'শিক্ষার্থী'], ['routine', 'রুটিন'], ['fees', 'ফি'], ['notices', 'নোটিশ']];
const upd = (set, obj) => (k) => (e) => set({ ...obj, [k]: e.target.value });

export default function HeadManage() {
  const { profile } = useAuth();
  const inst = profile.institution_id;
  const [tab, setTab] = useState('students');
  const [msg, setMsg] = useState(null);
  const [students, setStudents] = useState([]);

  const loadStudents = useCallback(async () => {
    const { data } = await supabase.from('students').select('*').eq('institution_id', inst).order('current_class').order('current_roll');
    setStudents(data || []);
  }, [inst]);
  useEffect(() => { loadStudents(); }, [loadStudents]);

  const ok = (text) => setMsg({ type: 'ok', text });
  const fail = (error) => setMsg({ type: 'error', text: error.message });

  return (
    <div className="space-y-3">
      <div className="flex gap-1 overflow-x-auto">
        {TABS.map(([k, v]) => <button key={k} onClick={() => { setTab(k); setMsg(null); }} className={`btn ${tab === k ? 'btn-primary' : 'btn-ghost'}`}>{v}</button>)}
      </div>
      <Msg msg={msg} />
      {tab === 'students' && <Students {...{ inst, students, loadStudents, ok, fail }} />}
      {tab === 'routine' && <Routine {...{ inst, ok, fail }} />}
      {tab === 'fees' && <Fees {...{ inst, students, profile, ok, fail }} />}
      {tab === 'notices' && <Notices {...{ inst, profile, ok, fail }} />}
    </div>
  );
}

function Students({ inst, students, loadStudents, ok, fail }) {
  const blank = { name: '', name_bn: '', father_name: '', mother_name: '', guardian_phone: '', gender: 'male', date_of_birth: '', current_class: 1, current_roll: '', section: '', admission_class: '', admission_year: '' };
  const [f, setF] = useState(blank);
  const s = upd(setF, f);

  const add = async (e) => {
    e.preventDefault();
    const row = { ...f, institution_id: inst, current_class: Number(f.current_class), current_roll: Number(f.current_roll) };
    // empty = same as current class / this year (the DB trigger fills them); fill only for students admitted earlier
    row.admission_class = f.admission_class ? Number(f.admission_class) : null;
    row.admission_year = f.admission_year ? Number(f.admission_year) : null;
    row.admission_roll = row.admission_class || row.admission_year ? Number(f.current_roll) : null;
    const { data, error } = await supabase.from('students').insert(row).select().single();
    if (error) return fail(error);
    ok(`যুক্ত হয়েছে। Student ID: ${data.student_id}`);
    setF(blank); loadStudents(); pullRoster().catch(() => {});
  };

  const toggle = async (st) => {
    const { error } = await supabase.from('students').update({ exclude_from_attendance: !st.exclude_from_attendance }).eq('id', st.id);
    if (error) return fail(error);
    loadStudents(); pullRoster().catch(() => {});
  };

  return (
    <>
      <form onSubmit={add} className="card grid gap-3 sm:grid-cols-4">
        <h2 className="font-semibold sm:col-span-4">নতুন শিক্ষার্থী (Student ID স্বয়ংক্রিয়)</h2>
        <Field label="নাম"><input className="input" required value={f.name} onChange={s('name')} /></Field>
        <Field label="পিতার নাম"><input className="input" value={f.father_name} onChange={s('father_name')} /></Field>
        <Field label="মাতার নাম"><input className="input" value={f.mother_name} onChange={s('mother_name')} /></Field>
        <Field label="অভিভাবকের মোবাইল"><input className="input" required value={f.guardian_phone} onChange={s('guardian_phone')} /></Field>
        <Field label="জন্ম তারিখ"><input type="date" className="input" required value={f.date_of_birth} onChange={s('date_of_birth')} /></Field>
        <Field label="শ্রেণি"><input type="number" min="1" max="10" className="input" required value={f.current_class} onChange={s('current_class')} /></Field>
        <Field label="রোল"><input type="number" min="1" max="99" className="input" required value={f.current_roll} onChange={s('current_roll')} /></Field>
        <Field label="লিঙ্গ"><select className="input" value={f.gender} onChange={s('gender')}><option value="male">ছেলে</option><option value="female">মেয়ে</option><option value="other">অন্যান্য</option></select></Field>
        <Field label="প্রথম ভর্তির শ্রেণি (পুরনো হলে)"><input type="number" min="1" max="10" className="input" value={f.admission_class} onChange={s('admission_class')} /></Field>
        <Field label="প্রথম ভর্তির সাল (পুরনো হলে)"><input type="number" className="input" placeholder="2022" value={f.admission_year} onChange={s('admission_year')} /></Field>
        <div className="flex items-end sm:col-span-2"><button className="btn btn-primary w-full">যুক্ত করুন</button></div>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b text-left text-xs text-slate-500"><th className="py-1">শ্রেণি</th><th>রোল</th><th>নাম</th><th>Student ID</th><th>হাজিরায়</th></tr></thead>
          <tbody>{students.map((st) => (
            <tr key={st.id} className="border-b last:border-0">
              <td className="py-1">{bn(st.current_class)}</td><td>{bn(st.current_roll)}</td><td>{st.name}</td>
              <td className="font-mono text-xs">{st.student_id}</td>
              <td><input type="checkbox" checked={!st.exclude_from_attendance} onChange={() => toggle(st)} title="টিক তুললে হাজিরা খাতা থেকে সাময়িক বাদ" /></td>
            </tr>))}</tbody>
        </table>
      </div>
    </>
  );
}

function Routine({ inst, ok, fail }) {
  const blank = { day_of_week: 6, class_no: '', subject: '', teacher_name: '', room: '', start_time: '10:00', end_time: '10:40' };
  const [f, setF] = useState(blank);
  const [rows, setRows] = useState([]);
  const s = upd(setF, f);
  const load = useCallback(async () => {
    const { data } = await supabase.from('routines').select('*').eq('institution_id', inst).order('day_of_week').order('start_time');
    setRows(data || []);
  }, [inst]);
  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    const { error } = await supabase.from('routines').insert({ ...f, institution_id: inst, day_of_week: Number(f.day_of_week), class_no: f.class_no ? Number(f.class_no) : null });
    if (error) return fail(error);
    ok('রুটিন যুক্ত হয়েছে।'); load();
  };
  const del = async (id) => { const { error } = await supabase.from('routines').delete().eq('id', id); if (error) return fail(error); load(); };

  return (
    <>
      <form onSubmit={add} className="card grid gap-3 sm:grid-cols-4">
        <Field label="বার"><select className="input" value={f.day_of_week} onChange={s('day_of_week')}>{DAYS_BN.map((d, i) => <option key={i} value={i}>{d}</option>)}</select></Field>
        <Field label="শ্রেণি"><input type="number" min="1" max="10" className="input" value={f.class_no} onChange={s('class_no')} /></Field>
        <Field label="বিষয়"><input className="input" required value={f.subject} onChange={s('subject')} /></Field>
        <Field label="শিক্ষক"><input className="input" value={f.teacher_name} onChange={s('teacher_name')} /></Field>
        <Field label="শুরু"><input type="time" className="input" required value={f.start_time} onChange={s('start_time')} /></Field>
        <Field label="শেষ"><input type="time" className="input" required value={f.end_time} onChange={s('end_time')} /></Field>
        <Field label="কক্ষ"><input className="input" value={f.room} onChange={s('room')} /></Field>
        <div className="flex items-end"><button className="btn btn-primary w-full">যুক্ত করুন</button></div>
      </form>
      <div className="card divide-y p-0">
        {rows.map((r) => (
          <div key={r.id} className="flex items-center gap-2 px-3 py-2 text-sm">
            <span className="w-24">{DAYS_BN[r.day_of_week]}</span><span className="w-24 text-xs">{hhmm(r.start_time)}–{hhmm(r.end_time)}</span>
            <span className="flex-1">{r.class_no ? `শ্রেণি ${bn(r.class_no)} · ` : ''}{r.subject} {r.teacher_name && `· ${r.teacher_name}`}</span>
            <button onClick={() => del(r.id)} className="text-red-600"><Trash2 className="h-4 w-4" /></button>
          </div>))}
      </div>
    </>
  );
}

function Fees({ inst, students, profile, ok, fail }) {
  const [f, setF] = useState({ student_id: '', fee_type: 'monthly', fee_month: todayStr().slice(0, 7), amount_due: '', amount_paid: 0 });
  const [rows, setRows] = useState([]);
  const s = upd(setF, f);
  const nameOf = Object.fromEntries(students.map((x) => [x.id, `${x.name} (${x.current_class}-${x.current_roll})`]));
  const load = useCallback(async () => {
    const { data } = await supabase.from('fees').select('*').eq('institution_id', inst).order('created_at', { ascending: false }).limit(100);
    setRows(data || []);
  }, [inst]);
  useEffect(() => { load(); }, [load]);

  const statusFor = (due, paid) => (paid >= due ? 'paid' : paid > 0 ? 'partial' : 'due');
  const add = async (e) => {
    e.preventDefault();
    const due = Number(f.amount_due), paid = Number(f.amount_paid);
    const { error } = await supabase.from('fees').insert({
      institution_id: inst, student_id: f.student_id, fee_type: f.fee_type, fee_month: `${f.fee_month}-01`,
      amount_due: due, amount_paid: paid, status: statusFor(due, paid), paid_on: paid > 0 ? todayStr() : null, created_by: profile.id,
    });
    if (error) return fail(error);
    ok('ফি যুক্ত হয়েছে।'); load();
  };
  const markPaid = async (r) => {
    const { error } = await supabase.from('fees').update({ amount_paid: r.amount_due, status: 'paid', paid_on: todayStr() }).eq('id', r.id);
    if (error) return fail(error); load();
  };

  return (
    <>
      <form onSubmit={add} className="card grid gap-3 sm:grid-cols-3">
        <Field label="শিক্ষার্থী" className="sm:col-span-3">
          <select className="input" required value={f.student_id} onChange={s('student_id')}>
            <option value="">-- বাছুন --</option>{students.map((x) => <option key={x.id} value={x.id}>{nameOf[x.id]}</option>)}
          </select>
        </Field>
        <Field label="ফির ধরন"><select className="input" value={f.fee_type} onChange={s('fee_type')}><option value="monthly">মাসিক বেতন</option><option value="exam">পরীক্ষা</option><option value="admission">ভর্তি</option><option value="other">অন্যান্য</option></select></Field>
        <Field label="মাস"><input type="month" className="input" value={f.fee_month} onChange={s('fee_month')} /></Field>
        <Field label="ধার্য (৳)"><input type="number" min="0" className="input" required value={f.amount_due} onChange={s('amount_due')} /></Field>
        <Field label="জমা (৳)"><input type="number" min="0" className="input" value={f.amount_paid} onChange={s('amount_paid')} /></Field>
        <div className="flex items-end"><button className="btn btn-primary w-full">যুক্ত করুন</button></div>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-slate-500"><th className="py-1">শিক্ষার্থী</th><th>মাস</th><th className="text-right">ধার্য</th><th className="text-right">জমা</th><th>অবস্থা</th><th></th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="border-b last:border-0">
              <td className="py-1">{nameOf[r.student_id] || '-'}</td><td>{r.fee_month?.slice(0, 7)}</td>
              <td className="text-right">{r.amount_due}</td><td className="text-right">{r.amount_paid}</td><td>{r.status}</td>
              <td>{r.status !== 'paid' && <button className="text-xs text-brand-600 underline" onClick={() => markPaid(r)}>পরিশোধিত</button>}</td>
            </tr>))}</tbody></table>
      </div>
    </>
  );
}

function Notices({ inst, profile, ok, fail }) {
  const [f, setF] = useState({ title: '', body: '', audience: 'all', is_pinned: false });
  const [rows, setRows] = useState([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from('notices').select('*').eq('institution_id', inst).order('published_at', { ascending: false });
    setRows(data || []);
  }, [inst]);
  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    const { error } = await supabase.from('notices').insert({ ...f, institution_id: inst, created_by: profile.id });
    if (error) return fail(error);
    ok('নোটিশ প্রকাশিত হয়েছে।'); setF({ title: '', body: '', audience: 'all', is_pinned: false }); load();
  };
  const del = async (id) => { const { error } = await supabase.from('notices').delete().eq('id', id); if (error) return fail(error); load(); };

  return (
    <>
      <form onSubmit={add} className="card space-y-3">
        <Field label="শিরোনাম"><input className="input" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="বিস্তারিত"><textarea className="input" rows="3" required value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
        <div className="flex flex-wrap items-center gap-3">
          <select className="input max-w-[10rem]" value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}><option value="all">সবাই</option><option value="teachers">শুধু শিক্ষক</option><option value="parents">শুধু অভিভাবক</option></select>
          <label className="text-sm"><input type="checkbox" className="mr-1" checked={f.is_pinned} onChange={(e) => setF({ ...f, is_pinned: e.target.checked })} />পিন করুন</label>
          <button className="btn btn-primary ml-auto">প্রকাশ</button>
        </div>
      </form>
      <div className="card divide-y p-0">
        {rows.map((n) => (
          <div key={n.id} className="flex items-start gap-2 px-3 py-2 text-sm">
            <div className="flex-1"><div className="font-medium">{n.title} <span className="text-xs text-slate-400">({n.audience})</span></div><div className="text-slate-600">{n.body}</div></div>
            <button onClick={() => del(n.id)} className="text-red-600"><Trash2 className="h-4 w-4" /></button>
          </div>))}
      </div>
    </>
  );
}
