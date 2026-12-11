import { useLiveQuery } from 'dexie-react-hooks';
import { CloudOff, RefreshCw, Wifi } from 'lucide-react';
import { db, syncOutbox } from '@/lib/dexie';
import { useOnline } from '@/hooks/useRoster';

export default function OfflineBadge() {
  const online = useOnline();
  const pending = useLiveQuery(() => db.outbox.count(), [], 0);
  return (
    <button
      onClick={() => syncOutbox().catch(() => {})}
      title="এখনই সিঙ্ক করুন"
      className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${online ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-800'}`}
    >
      {online ? <Wifi className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
      {online ? 'অনলাইন' : 'অফলাইন'}
      {pending > 0 && (<><RefreshCw className="ml-1 h-3 w-3" />{pending} বাকি</>)}
    </button>
  );
}
