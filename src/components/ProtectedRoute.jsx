import { Navigate, Outlet } from 'react-router-dom';
import { ROLE_HOME, useAuth } from '@/context/AuthContext';
import { Spinner } from './ui';

/** <Route element={<ProtectedRoute roles={['head','teacher']} />}> ... </Route> */
export default function ProtectedRoute({ roles }) {
  const { session, role, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!session) return <Navigate to="/login" replace />;
  if (!role) return roles.includes('parent') ? <Outlet /> : <Navigate to="/parent" replace />; // new parent still has to link a child
  if (!roles.includes(role)) return <Navigate to={ROLE_HOME[role]} replace />;
  return <Outlet />;
}
