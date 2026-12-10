import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { clearOfflineData, fullSync, pendingCount, syncOutbox } from '@/lib/dexie';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export const ROLE_HOME = { admin: '/admin', head: '/head', teacher: '/teacher', parent: '/parent' };

const CACHE_KEY = 'ngsp_profile_cache'; // lets a logged-in teacher reopen the app offline
const readCache = (uid) => {
  try { const c = JSON.parse(localStorage.getItem(CACHE_KEY)); return c?.uid === uid ? c : null; } catch { return null; }
};

/** 01XXXXXXXXX -> +8801XXXXXXXXX */
export function normalizePhone(v) {
  const d = v.replace(/\D/g, '');
  if (d.startsWith('880')) return `+${d}`;
  if (d.startsWith('0')) return `+88${d}`;
  return v.trim().startsWith('+') ? `+${d}` : `+880${d}`;
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [institution, setInstitution] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (user) => {
    if (!user) { setProfile(null); setInstitution(null); return; }
    try {
      const { data: p, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (error) throw error;
      let inst = null;
      if (p?.institution_id) {
        const r = await supabase.from('institutions').select('*').eq('id', p.institution_id).maybeSingle();
        if (r.error) throw r.error;
        inst = r.data;
      }
      setProfile(p); setInstitution(inst);
      localStorage.setItem(CACHE_KEY, JSON.stringify({ uid: user.id, profile: p, institution: inst }));
    } catch {
      const c = readCache(user.id); // offline fallback
      if (c) { setProfile(c.profile); setInstitution(c.institution); }
    }
  }, []);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      await loadProfile(data.session?.user);
      if (alive) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setTimeout(() => loadProfile(s?.user), 0); // never await supabase calls inside this callback
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [loadProfile]);

  const role = profile && profile.is_active !== false ? profile.role : null;

  // staff: pull roster/tests and push pending work in the background
  useEffect(() => {
    if (role === 'head' || role === 'teacher') fullSync().catch(() => {});
  }, [role]);

  const signInWithPassword = (email, password) =>
    supabase.auth.signInWithPassword({ email: email.trim(), password });

  // Parent OTP (email OTP is free; phone OTP needs an SMS provider configured in Supabase)
  const sendOtp = (identifier) =>
    identifier.includes('@')
      ? supabase.auth.signInWithOtp({ email: identifier.trim(), options: { shouldCreateUser: true } })
      : supabase.auth.signInWithOtp({ phone: normalizePhone(identifier) });

  const verifyOtp = (identifier, token) =>
    identifier.includes('@')
      ? supabase.auth.verifyOtp({ email: identifier.trim(), token: token.trim(), type: 'email' })
      : supabase.auth.verifyOtp({ phone: normalizePhone(identifier), token: token.trim(), type: 'sms' });

  const signOut = async () => {
    const pending = await pendingCount();
    if (pending > 0) {
      if (navigator.onLine) await syncOutbox().catch(() => {});
      const left = await pendingCount();
      if (left > 0 && !window.confirm(`${left}টি তথ্য এখনো সার্ভারে যায়নি। লগআউট করলে তা হারিয়ে যাবে। তবুও লগআউট করবেন?`)) return;
    }
    await supabase.auth.signOut();
    await clearOfflineData();
    localStorage.removeItem(CACHE_KEY);
    setProfile(null); setInstitution(null); setSession(null);
  };

  const value = useMemo(() => ({
    session, user: session?.user ?? null, profile, institution, role, loading,
    signInWithPassword, sendOtp, verifyOtp, signOut,
    refreshProfile: () => loadProfile(session?.user),
    hasRole: (...roles) => roles.includes(role),
  }), [session, profile, institution, role, loading, loadProfile]); // eslint-disable-line

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
