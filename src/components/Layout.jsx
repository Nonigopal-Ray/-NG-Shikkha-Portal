import { NavLink, Outlet } from 'react-router-dom';
import { GraduationCap, LogOut } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import Footer from './Footer';
import OfflineBadge from './OfflineBadge';

const STAFF = [
  ['/attendance', 'হাজিরা খাতা'], ['/call-tracker', 'কল ট্র্যাকার'], ['/register', 'মাসিক রেজিস্টার'],
  ['/marks', 'নম্বর এন্ট্রি'], ['/results', 'ফলাফল'],
];
const NAV = {
  admin: [['/admin', 'ড্যাশবোর্ড']],
  head: [['/head', 'ড্যাশবোর্ড'], ...STAFF, ['/manage', 'ম্যানেজ']],
  teacher: [['/teacher', 'ড্যাশবোর্ড'], ...STAFF],
  parent: [['/parent', 'আমার সন্তান']],
};
const ROLE_BN = { admin: 'অ্যাডমিন', head: 'প্রধান শিক্ষক', teacher: 'শিক্ষক', parent: 'অভিভাবক' };

export default function Layout() {
  const { role, profile, institution, signOut } = useAuth();
  const links = NAV[role] || NAV.parent;
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2">
          <GraduationCap className="h-6 w-6 text-brand-600" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold">{institution?.name || 'NG Shikkha Portal'}</div>
            <div className="truncate text-xs text-slate-500">{profile?.full_name} · {ROLE_BN[role] || 'অভিভাবক'}</div>
          </div>
          {role !== 'parent' && role !== 'admin' && <OfflineBadge />}
          <button className="btn btn-ghost !px-2" onClick={signOut} title="লগআউট"><LogOut className="h-4 w-4" /></button>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end
              className={({ isActive }) => `whitespace-nowrap rounded-full px-3 py-1 text-sm ${isActive ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-4"><Outlet /></main>
      <Footer />
    </div>
  );
}
