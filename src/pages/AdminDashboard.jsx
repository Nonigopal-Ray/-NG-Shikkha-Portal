import { useCallback, useEffect, useState } from 'react';
import { Building2, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import NowRunning from '@/components/NowRunning';
import { Field, Msg, Spinner, StatCard } from '@/components/ui';

export default function AdminDashboard() {
  const [list, setList] = useState(null);
  const [students, setStudents] = useState(0);
  const [selected, setSelected] = useState('');
  const [form, setForm] = useState({ name: '', name_bn: '', institution_type: 'school', address: '', phone: '' });
  const [msg, setMsg] = useState(null);

  const load = useCallback(async () => {
    const [i, s] = await Promise.all([
      supabase.from('institutions').select('*').order('created_at'),
      supabase.from('students').select('id', { count: 'exact', head: true }),
    ]);
    setList(i.data || []);
    setStudents(s.count || 0);
    setSelected((cur) => cur || i.data?.[0]?.id || '');
  }, []);
  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault();
    const { data, error } = await supabase.from('institutions').insert(form).select().single();
    if (error) return setMsg({ type: 'error', text: error.message });
    setMsg({ type: 'ok', text: `প্রতিষ্ঠান তৈরি হয়েছে। EIIN: ${data.eiin}` });
    setForm({ name: '', name_bn: '', institution_type: 'school', address: '', phone: '' });
    load();
  };

  const update = async (id, patch) => {
    const { error } = await supabase.from('institutions').update(patch).eq('id', id);
    setMsg(error ? { type: 'error', text: error.message } : { type: 'ok', text: 'সংরক্ষিত হয়েছে।' });
    load();
  };

  if (!list) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard icon={Building2} label="মোট প্রতিষ্ঠান" value={list.length} />
        <StatCard icon={Users} label="মোট শিক্ষার্থী" value={students} tone="green" />
      </div>

      <div className="space-y-2">
        <select className="input max-w-xs" value={selected} onChange={(e) => setSelected(e.target.value)}>
          {list.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.eiin})</option>)}
        </select>
        <NowRunning institutionId={selected} />
      </div>

      <form onSubmit={create} className="card grid gap-3 sm:grid-cols-3">
        <h2 className="font-semibold sm:col-span-3">নতুন প্রতিষ্ঠান (EIIN স্বয়ংক্রিয়ভাবে তৈরি হবে)</h2>
        <Field label="নাম (English)"><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="নাম (বাংলা)"><input className="input" value={form.name_bn} onChange={(e) => setForm({ ...form, name_bn: e.target.value })} /></Field>
        <Field label="ধরন">
          <select className="input" value={form.institution_type} onChange={(e) => setForm({ ...form, institution_type: e.target.value })}>
            <option value="school">স্কুল</option><option value="coaching">কোচিং</option>
          </select>
        </Field>
        <Field label="ঠিকানা"><input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
        <Field label="ফোন"><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
        <div className="flex items-end"><button className="btn btn-primary w-full">তৈরি করুন</button></div>
      </form>
      <Msg msg={msg} />

      <div className="card overflow-x-auto">
        <h2 className="mb-2 font-semibold">কন্ট্রোল প্যানেল</h2>
        <table className="w-full text-sm">
          <thead><tr className="border-b text-left text-xs text-slate-500">
            <th className="py-1 pr-2">EIIN</th><th className="pr-2">প্রতিষ্ঠান</th><th className="pr-2">Result Prepared By (ডিফল্ট)</th><th>সক্রিয়</th>
          </tr></thead>
          <tbody>
            {list.map((i) => (
              <tr key={i.id} className="border-b last:border-0">
                <td className="py-1.5 pr-2 font-mono text-xs">{i.eiin}</td>
                <td className="pr-2">{i.name}</td>
                <td className="pr-2">
                  <input className="input !py-1" defaultValue={i.result_prepared_by}
                    onBlur={(e) => e.target.value !== i.result_prepared_by && update(i.id, { result_prepared_by: e.target.value })} />
                </td>
                <td><input type="checkbox" checked={i.is_active} onChange={(e) => update(i.id, { is_active: e.target.checked })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
