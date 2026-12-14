import { lazy, Suspense, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { clearSession, getStoredUser, getToken, saveSession } from './api.js';
import AuthPage from './pages/AuthPage.jsx';
import Layout from './components/Layout.jsx';

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const History = lazy(() => import('./pages/History.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const Doctor = lazy(() => import('./pages/Doctor.jsx'));
const ImportExport = lazy(() => import('./pages/ImportExport.jsx'));
const FollowPage = lazy(() => import('./pages/FollowPage.jsx'));
const Clinic = lazy(() => import('./pages/Clinic.jsx'));

export default function App() {
  const [user, setUser] = useState(() => (getToken() ? getStoredUser() : null));

  function handleAuth(session) {
    saveSession(session);
    setUser(session.user);
  }

  function handleLogout() {
    clearSession();
    setUser(null);
  }

  function handleUserUpdate(nextUser) {
    saveSession({ token: getToken(), user: nextUser });
    setUser(nextUser);
  }

  return (
    <Suspense fallback={<p className="page-loading muted">Loading…</p>}>
      <Routes>
        <Route path="/follow/:token" element={<FollowPage />} />
        {user ? (
          <Route element={<Layout user={user} onLogout={handleLogout} />}>
            <Route index element={<Dashboard user={user} onLogout={handleLogout} />} />
            <Route path="history" element={<History user={user} onLogout={handleLogout} />} />
            <Route path="data" element={<ImportExport onLogout={handleLogout} />} />
            <Route path="clinic" element={<Clinic user={user} onLogout={handleLogout} />} />
            <Route
              path="profile"
              element={
                <Profile user={user} onUserUpdate={handleUserUpdate} onLogout={handleLogout} />
              }
            />
            <Route
              path="doctor"
              element={
                user.role === 'doctor' ? (
                  <Doctor user={user} onLogout={handleLogout} />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        ) : (
          <Route path="*" element={<AuthPage onAuth={handleAuth} />} />
        )}
      </Routes>
    </Suspense>
  );
}
