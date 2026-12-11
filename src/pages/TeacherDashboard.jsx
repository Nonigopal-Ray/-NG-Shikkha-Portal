import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpenCheck, CalendarDays, ClipboardList, PhoneCall, RefreshCw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { fullSync } from '@/lib/dexie';
import NowRunning from '@/components/NowRunning';
import NoticeList from '@/components/NoticeList';
import { Msg } from '@/components/ui';
import { DAYS_BN, dhakaNow } from '@/utils/helpers';

const tiles = [
  ['/attendance', 'হাজিরা খাতা', 'সকাল / বিকাল শিফট', ClipboardList],
  ['/marks', 'ক্লাস টেস্ট নম্বর', 'অফলাইনেও কাজ করে', BookOpenCheck],
  ['/register', 'মাসিক রেজিস্টার', 'মাসের হাজিরা ছক', CalendarDays],
  ['/call-tracker', 'অনুপস্থিতের কল', 'কল হয়েছে কিনা ট্র্যাক', PhoneCall],
];

export default function TeacherDashboard() {
  const { profile } = useAuth();
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const sync = async () => {
    setBusy(true);
    try {
      const r = await fullSync();
      setMsg({ type: 'ok', text: `সিঙ্ক সম্পন্ন (${r.synced}টি পাঠানো হয়েছে, ${r.remaining}টি বাকি)।` });
    } catch (e) { setMsg({ type: 'error', text: `সিঙ্ক ব্যর্থ: ${e.message}` }); }
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold">স্বাগতম, {profile.full_name}</h1>
          <p className="text-sm text-slate-500">আজ {DAYS_BN[dhakaNow().day]}</p>
        </div>
        <button className="btn btn-ghost" onClick={sync} disabled={busy}><RefreshCw className="h-4 w-4" /> সিঙ্ক</button>
      </div>
      <Msg msg={msg} />
      <NowRunning institutionId={profile.institution_id} />
      <div className="grid gap-3 sm:grid-cols-2">
        {tiles.map(([to, title, sub, Icon]) => (
          <Link key={to} to={to} className="card flex items-center gap-3 hover:border-brand-500">
            <Icon className="h-7 w-7 text-brand-600" />
            <div><div className="font-semibold">{title}</div><div className="text-xs text-slate-500">{sub}</div></div>
          </Link>
        ))}
      </div>
      <NoticeList institutionId={profile.institution_id} />
    </div>
  );
}
