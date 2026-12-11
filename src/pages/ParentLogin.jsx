import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Smartphone } from 'lucide-react';
import { ROLE_HOME, useAuth } from '@/context/AuthContext';
import Footer from '@/components/Footer';
import { Field, Msg } from '@/components/ui';

/** Parent OTP login. Step 1: send code to phone/email. Step 2: enter the 6-digit code. */
export default function ParentLogin() {
  const { session, role, sendOtp, verifyOtp } = useAuth();
  const [id, setId] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  if (session) return <Navigate to={role ? ROLE_HOME[role] : '/parent'} replace />;

  const send = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const { error } = await sendOtp(id);
    if (error) setMsg({ type: 'error', text: `কোড পাঠানো যায়নি: ${error.message}` });
    else { setSent(true); setMsg({ type: 'ok', text: 'কোড পাঠানো হয়েছে।' }); }
    setBusy(false);
  };

  const verify = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const { error } = await verifyOtp(id, code);
    if (error) setMsg({ type: 'error', text: 'কোড ভুল বা মেয়াদ শেষ।' });
    setBusy(false);
  };

  return (
    <div className="flex min-h-screen flex-col">
      <div className="grid flex-1 place-items-center p-4">
        <form onSubmit={sent ? verify : send} className="card w-full max-w-sm space-y-3">
          <div className="text-center">
            <Smartphone className="mx-auto h-10 w-10 text-brand-600" />
            <h1 className="mt-2 text-xl font-bold">অভিভাবক লগইন</h1>
            <p className="text-sm text-slate-500">মোবাইল নম্বর বা ইমেইলে OTP কোড যাবে</p>
          </div>
          <Field label="মোবাইল নম্বর (01XXXXXXXXX) বা ইমেইল">
            <input className="input" required disabled={sent} value={id} onChange={(e) => setId(e.target.value)} />
          </Field>
          {sent && (
            <Field label="OTP কোড">
              <input className="input tracking-widest" required inputMode="numeric" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} />
            </Field>
          )}
          <Msg msg={msg} />
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'অপেক্ষা করুন...' : sent ? 'যাচাই করুন' : 'OTP পাঠান'}</button>
          {sent && <button type="button" className="btn btn-ghost w-full" onClick={() => { setSent(false); setCode(''); setMsg(null); }}>নম্বর/ইমেইল বদলান</button>}
          <p className="text-center text-sm"><Link className="text-brand-600 underline" to="/login">শিক্ষক লগইন</Link></p>
        </form>
      </div>
      <Footer />
    </div>
  );
}
