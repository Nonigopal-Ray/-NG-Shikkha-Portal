import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, ROLE_HOME, useAuth } from '@/context/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import Layout from '@/components/Layout';
import { Spinner } from '@/components/ui';
import Login from '@/pages/Login';
import ParentLogin from '@/pages/ParentLogin';
import AdminDashboard from '@/pages/AdminDashboard';
import HeadDashboard from '@/pages/HeadDashboard';
import TeacherDashboard from '@/pages/TeacherDashboard';
import Attendance from '@/pages/Attendance';
import CallTracker from '@/pages/CallTracker';
import MonthlyRegister from '@/pages/MonthlyRegister';
import MarksEntry from '@/pages/MarksEntry';
import Results from '@/pages/Results';
import ParentPortal from '@/pages/ParentPortal';
import HeadManage from '@/pages/HeadManage';

function HomeRedirect() {
  const { session, role, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!session) return <Navigate to="/login" replace />;
  return <Navigate to={role ? ROLE_HOME[role] : '/parent'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/parent-login" element={<ParentLogin />} />
        <Route path="/" element={<HomeRedirect />} />

        <Route element={<Layout />}>
          <Route element={<ProtectedRoute roles={['admin']} />}>
            <Route path="/admin" element={<AdminDashboard />} />
          </Route>
          <Route element={<ProtectedRoute roles={['head']} />}>
            <Route path="/head" element={<HeadDashboard />} />
            <Route path="/manage" element={<HeadManage />} />
          </Route>
          <Route element={<ProtectedRoute roles={['teacher']} />}>
            <Route path="/teacher" element={<TeacherDashboard />} />
          </Route>
          <Route element={<ProtectedRoute roles={['head', 'teacher']} />}>
            <Route path="/attendance" element={<Attendance />} />
            <Route path="/call-tracker" element={<CallTracker />} />
            <Route path="/register" element={<MonthlyRegister />} />
            <Route path="/marks" element={<MarksEntry />} />
            <Route path="/results" element={<Results />} />
          </Route>
          <Route element={<ProtectedRoute roles={['parent']} />}>
            <Route path="/parent" element={<ParentPortal />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
