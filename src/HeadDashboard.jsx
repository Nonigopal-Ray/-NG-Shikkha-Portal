import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, UserCheck, UserX, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import NowRunning from '@/components/NowRunning';
import NoticeList from '@/components/NoticeList';
import { StatCard } from '@/components/ui';
import { bn, SHIFTS, todayStr } from '@/utils/helpers';

export default function HeadDashboard() {
  const { profile } = useAuth();
  const [s, setS] = useState({ students: 0, due: 0, att: { morning: { p: 0, a: 0 }, afternoon: { p: 0, a: 0 } } });

  useEffect(() => {
    (async () => {
      const [st, att, fees] = await Promise.all([
        supabase.from('students').select('id', { count: 'exact', head: true }).eq('status', 'active'),
        supabase.from('attendance').select('status,shift').eq('attendance_date', todayStr()),
        supabase.from('fees').select('amount_due,amount_paid,status').in('status', ['due', 'partial']),
      ]);
      const a = { morning: { p: 0, a: 0 }, afternoon: { p: 0, a: 0 } };
      (att.data || []).forEach((r) => { if (r.status === 'absent') a[r.shift].a++; else a[r.shift].p++; });
      const due = (fees.data || []).reduce((sum, f) => sum + Number(f.amount_due) - Number(f.amount_paid), 0);
      setS({ students: st.count || 0, due, att: a });
    })();
  }, []);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Users} label="সক্রিয় শিক্ষার্থী" value={bn(s.students)} />
        <StatCard icon={UserCheck} label="আজ উপস্থিত (সকাল)" value={bn(s.att.morning.p)} tone="green" />
        <StatCard icon={UserX} label="আজ অনুপস্থিত (সকাল)" value={bn(s.att.morning.a)} tone="red" />
        <StatCard icon={Banknote} label="মোট বকেয়া ফি" value={`৳ ${bn(s.due)}`} tone="red" />
      </div>
      <p className="text-xs text-slate-500">
        {Object.entries(SHIFTS).map(([k, v]) => `${v}: উপস্থিত ${bn(s.att[k].p)}, অনুপস্থিত ${bn(s.att[k].a)}`).join(' · ')}
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <NowRunning institutionId={profile.institution_id} />
        <NoticeList institutionId={profile.institution_id} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Link className="btn btn-primary" to="/attendance">হাজিরা খাতা</Link>
        <Link className="btn btn-ghost" to="/call-tracker">কল ট্র্যাকার</Link>
        <Link className="btn btn-ghost" to="/results">ফলাফল</Link>
        <Link className="btn btn-ghost" to="/manage">শিক্ষার্থী / রুটিন / ফি</Link>
      </div>
    </div>
  );
}
