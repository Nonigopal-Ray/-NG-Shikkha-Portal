import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { DAYS_BN, bn, dhakaNow, hhmm, toMin } from '@/utils/helpers';

/** Live "now running" class, computed from the routine table and Dhaka time. Updates every 30 s. */
export default function NowRunning({ institutionId }) {
  const [rows, setRows] = useState([]);
  const [now, setNow] = useState(dhakaNow());

  useEffect(() => {
    if (!institutionId) return;
    supabase.from('routines').select('*').eq('institution_id', institutionId)
      .then(({ data }) => setRows(data || []));
  }, [institutionId]);

  useEffect(() => {
    const t = setInterval(() => setNow(dhakaNow()), 30000);
    return () => clearInterval(t);
  }, []);

  const today = rows.filter((r) => r.day_of_week === now.day).sort((a, b) => toMin(a.start_time) - toMin(b.start_time));
  const running = today.filter((r) => toMin(r.start_time) <= now.minutes && now.minutes < toMin(r.end_time));
  const next = today.find((r) => toMin(r.start_time) > now.minutes);

  const line = (r) => `${r.class_no ? `শ্রেণি ${bn(r.class_no)} · ` : ''}${r.subject}${r.teacher_name ? ` · ${r.teacher_name}` : ''}${r.room ? ` · কক্ষ ${r.room}` : ''}`;

  return (
    <div className="card">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Clock className="h-4 w-4 text-brand-600" /> এখন চলছে
        <span className="ml-auto text-xs font-normal text-slate-500">{DAYS_BN[now.day]}</span>
      </div>
      {running.length ? running.map((r) => (
        <div key={r.id} className="mb-1 flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
          <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-600" /></span>
          <span className="font-medium">{line(r)}</span>
          <span className="ml-auto text-xs">{hhmm(r.start_time)}–{hhmm(r.end_time)}</span>
        </div>
      )) : <p className="text-sm text-slate-500">এই মুহূর্তে কোনো ক্লাস চলছে না।</p>}
      {next && <p className="mt-2 text-xs text-slate-500">পরবর্তী: {line(next)} ({hhmm(next.start_time)})</p>}
    </div>
  );
}
