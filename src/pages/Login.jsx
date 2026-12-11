import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';
import { ROLE_HOME, useAuth } from '@/context/AuthContext';
import Footer from '@/components/Footer';
import { Field, Msg } from '@/components/ui';

export default function Login() {
  const { session, role, signInWithPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  if (session && role) return <Navigate to={ROLE_HOME[role]} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const { error } = await signInWithPassword(email, password);
    if (error) setMsg({ type: 'error', text: 'ইমেইল বা পাসওয়ার্ড ভুল।' });
    setBusy(false);
  };

  return (
    <div className="flex min-h-screen flex-col">
      <div className="grid flex-1 place-items-center p-4">
        <form onSubmit={submit} className="card w-full max-w-sm space-y-3">
          <div className="text-center">
            <GraduationCap className="mx-auto h-10 w-10 text-brand-600" />
            <h1 className="mt-2 text-xl font-bold">NG Shikkha Portal</h1>
            <p className="text-sm text-slate-500">শিক্ষক / প্রধান শিক্ষক / অ্যাডমিন লগইন</p>
          </div>
          <Field label="ইমেইল"><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="পাসওয়ার্ড"><input className="input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Msg msg={msg} />
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'অপেক্ষা করুন...' : 'লগইন'}</button>
          <p className="text-center text-sm"><Link className="text-brand-600 underline" to="/parent-login">অভিভাবক লগইন (OTP)</Link></p>
        </form>
      </div>
      <Footer />
    </div>
  );
}
