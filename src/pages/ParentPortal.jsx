import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Field, Msg, Spinner } from '@/components/ui';
import { SHIFTS, bn, fetchAll, todayStr } from '@/utils/helpers';

function ClaimForm({ onDone }) {
  const [f, setF] = useState({ eiin: '', code: '', phone: '', name: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    const { error } = await supabase.rpc('claim_parent_access', {
      p_eiin: f.eiin, p_student_code: f.code, p_guardian_phone: f.phone, p_name: f.name,
    });
    setBusy(false);
    if (error) return setMsg({ type: 'error', text: error.message });
    onDone();
  };
  return (
    <form onSubmit={submit} className="card mx-auto max-w-md space-y-3">
      <h1 className="text-lg font-bold">সন্তানকে যুক্ত করুন</h1>
      <p className="text-sm text-slate-500">প্রতিষ্ঠান যে তথ্য সংরক্ষণ করেছে সেটি দিন। (শিক্ষক হলে এখানে নয়, অ্যাডমিনের সাথে যোগাযোগ করুন।)</p>
      <Field label="প্রতিষ্ঠানের EIIN (যেমন EIIN100001)"><input className="input" required value={f.eiin} onChange={(e) => setF({ ...f, eiin: e.target.value })} /></Field>
      <Field label="Student ID (যেমন RS27120907)"><input className="input" required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
      <Field label="অভিভাবকের মোবাইল নম্বর (ভর্তির সময় দেওয়া)"><input className="input" required value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
      <Field label="আপনার নাম"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Msg msg={msg} />
      <button className="btn btn-primary w-full" disabled={busy}>যুক্ত করুন</button>
    </form>
  );
}

export default function ParentPortal() {
  const { role, refreshProfile } = useAuth();
  const [kids, setKids] = useState(null);
  const [kid, setKid] = useState(null);
  const [data, setData] = useState(null);

  const loadKids = useCallback(async () => {
    const { data: s } = await supabase.from('students').select('*').order('name');
    setKids(s || []);
    setKid((cur) => cur ?? s?.[0]?.id ?? null);
  }, []);
  useEffect(() => { if (role === 'parent') loadKids(); }, [role, loadKids]);

  useEffect(() => {
    if (!kid) return;
    (async () => {
      setData(null);
      const since = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
      const [marks, att, fees] = await Promise.all([
        fetchAll(() => supabase.from('marks').select('*').eq('student_id', kid)),
        fetchAll(() => supabase.from('attendance').select('status,shift,attendance_date').eq('student_id', kid).gte('attendance_date', since)),
        fetchAll(() => supabase.from('fees').select('*').eq('student_id', kid).order('fee_month', { ascending: false })),
      ]);
      const ids = [...new Set(marks.map((m) => m.class_test_id))];
      const { data: tests } = ids.length ? await supabase.from('class_tests').select('*').in('id', ids) : { data: [] };
      const tmap = Object.fromEntries((tests || []).map((t) => [t.id, t]));
      setData({
        marks: marks.map((m) => ({ ...m, test: tmap[m.class_test_id] })).filter((m) => m.test).sort((a, b) => b.test.test_date.localeCompare(a.test.test_date)),
        att, fees,
      });
    })();
  }, [kid]);

  if (role !== 'parent') return <ClaimForm onDone={async () => { await refreshProfile(); window.location.assign('/parent'); }} />;
  if (!kids) return <Spinner />;
  if (!kids.length) return <ClaimForm onDone={loadKids} />;

  const k = kids.find((x) => x.id === kid);
  const present = data?.att.filter((a) => a.status === 'present' || a.status === 'late').length ?? 0;
  const absent = data?.att.filter((a) => a.status === 'absent').length ?? 0;
  const due = data?.fees.reduce((s, f) => (f.status === 'waived' ? s : s + Number(f.amount_due) - Number(f.amount_paid)), 0) ?? 0;

  return (
    <div className="space-y-4">
      {kids.length > 1 && (
        <select className="input max-w-xs" value={kid} onChange={(e) => setKid(e.target.value)}>
          {kids.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      )}
      <div className="card">
        <h1 className="text-lg font-bold">{k.name}</h1>
        <p className="text-sm text-slate-500">শ্রেণি {bn(k.current_class)} · রোল {bn(k.current_roll)} · ID: <span className="font-mono">{k.student_id}</span></p>
      </div>
      {!data ? <Spinner /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card"><div className="text-xs text-slate-500">গত ৬০ দিনে উপস্থিত</div><div className="text-2xl font-bold text-green-600">{bn(present)}</div></div>
            <div className="card"><div className="text-xs text-slate-500">অনুপস্থিত</div><div className="text-2xl font-bold text-red-600">{bn(absent)}</div></div>
            <div className="card"><div className="text-xs text-slate-500">মোট বকেয়া</div><div className="text-2xl font-bold">৳ {bn(due)}</div></div>
          </div>

          <div className="card overflow-x-auto">
            <h2 className="mb-2 font-semibold">ক্লাস টেস্টের ফলাফল</h2>
            {!data.marks.length ? <p className="text-sm text-slate-500">এখনো কোনো ফলাফল নেই।</p> : (
              <table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-slate-500"><th className="py-1">তারিখ</th><th>বিষয়</th><th>টেস্ট</th><th className="text-right">প্রাপ্ত নম্বর</th></tr></thead>
                <tbody>{data.marks.map((m) => (
                  <tr key={m.id} className="border-b last:border-0">
                    <td className="py-1">{m.test.test_date}</td><td>{m.test.subject}</td><td>{m.test.title}</td>
                    <td className="text-right font-medium">{m.is_absent ? 'অনুপস্থিত' : `${m.marks_obtained ?? '-'} / ${m.test.full_marks}`}</td>
                  </tr>))}</tbody></table>
            )}
          </div>

          <div className="card overflow-x-auto">
            <h2 className="mb-2 font-semibold">ফি কার্ড</h2>
            {!data.fees.length ? <p className="text-sm text-slate-500">কোনো ফি রেকর্ড নেই।</p> : (
              <table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-slate-500"><th className="py-1">ধরন</th><th>মাস</th><th className="text-right">ধার্য</th><th className="text-right">জমা</th><th className="text-right">অবস্থা</th></tr></thead>
                <tbody>{data.fees.map((f) => (
                  <tr key={f.id} className="border-b last:border-0">
                    <td className="py-1">{f.fee_type}</td><td>{f.fee_month?.slice(0, 7) || '-'}</td>
                    <td className="text-right">৳ {f.amount_due}</td><td className="text-right">৳ {f.amount_paid}</td>
                    <td className={`text-right font-medium ${f.status === 'paid' ? 'text-green-600' : f.status === 'waived' ? 'text-slate-500' : 'text-red-600'}`}>
                      {{ paid: 'পরিশোধিত', due: 'বকেয়া', partial: 'আংশিক', waived: 'মওকুফ' }[f.status]}
                    </td>
                  </tr>))}</tbody></table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
