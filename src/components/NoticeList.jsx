import { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function NoticeList({ institutionId }) {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    if (!institutionId) return;
    supabase.from('notices').select('*').eq('institution_id', institutionId)
      .order('is_pinned', { ascending: false }).order('published_at', { ascending: false }).limit(5)
      .then(({ data }) => setRows(data || []));
  }, [institutionId]);
  if (!rows.length) return null;
  return (
    <div className="card">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><Megaphone className="h-4 w-4 text-brand-600" /> নোটিশ বোর্ড</div>
      <ul className="space-y-2">
        {rows.map((n) => (
          <li key={n.id} className="rounded-lg bg-slate-50 p-2 text-sm">
            <div className="font-medium">{n.is_pinned && '📌 '}{n.title}</div>
            <div className="whitespace-pre-line text-slate-600">{n.body}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
