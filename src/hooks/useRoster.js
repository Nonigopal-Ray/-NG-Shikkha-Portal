import { useEffect, useState } from 'react';
import { db, pullRoster } from '@/lib/dexie';

/** Students of one class from the offline cache (name + roll only). Pulls once if the cache is empty. */
export function useRoster(cls) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      if ((await db.roster.count()) === 0 && navigator.onLine) { try { await pullRoster(); } catch { /* offline */ } }
      const list = await db.roster.where('current_class').equals(Number(cls)).toArray();
      list.sort((a, b) => a.current_roll - b.current_roll);
      if (alive) { setStudents(list); setLoading(false); }
    })();
    return () => { alive = false; };
  }, [cls]);

  return { students, loading };
}

export function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setOn(true), down = () => setOn(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);
  return on;
}
