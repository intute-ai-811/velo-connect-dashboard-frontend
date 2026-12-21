import { useState, useEffect, Component } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import api, { refreshAccessToken, waitForRefresh, AUTH_REFRESHED_AT } from './api';
import LoginModal from './components/LoginModal';
import AdminDashboard from './components/AdminDashboard';
import CustomerDashboard from './components/CustomerDashboard';
import VehicleDetails from './components/VehicleDetails';
import CustomerMaster from './components/masters/CustomerMaster';
import VehicleMaster from './components/masters/VehicleMaster';

/* ── Error boundary — catches render errors so the whole app doesn't crash ── */
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Always log to console so devtools shows the real error
    console.error('[ErrorBoundary] Render error:', error);
    console.error('[ErrorBoundary] Component stack:', info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    const msg   = this.state.error?.message || String(this.state.error);
    const isDev = import.meta.env.DEV;

    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: '#010408', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        padding: '16px',
      }}>
        <div style={{
          maxWidth: 520, width: '100%',
          background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.22)',
          borderRadius: 16, padding: '32px 28px', textAlign: 'center',
        }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>⚠️</div>
          <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700, color: 'rgba(252,165,165,0.9)' }}>
            Something went wrong
          </h2>
          <p style={{ margin: '0 0 20px', fontSize: 13, color: 'rgba(252,165,165,0.55)', lineHeight: 1.5 }}>
            An unexpected error occurred. Please refresh the page or contact support if the problem persists.
          </p>
          {/* Error detail only in development — production shows the generic message */}
          {isDev && <pre style={{
            margin: '0 0 20px', padding: '12px 14px', borderRadius: 10, textAlign: 'left',
            background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(239,68,68,0.18)',
            fontSize: 11, color: 'rgba(252,165,165,0.65)', whiteSpace: 'pre-wrap', wordBreak: 'break-all',
            maxHeight: 160, overflowY: 'auto', fontFamily: 'monospace',
          }}>
            {msg}
          </pre>}
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: '10px 24px', borderRadius: 10, border: 'none',
              background: 'linear-gradient(135deg,#1e3a8a,#2563eb,#0ea5e9)',
              color: 'white', fontSize: 13, fontWeight: 600, cursor: 'pointer',
            }}
          >
            Reload page
          </button>
        </div>
      </div>
    );
  }
}

/* ── Route guard ── */
function ProtectedLayout({ user, allowedRoles, children }) {
  const location = useLocation();
  if (!user) return <Navigate to="/" state={{ from: location }} replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={user.role === 'admin' ? '/admin' : '/dashboard'} replace />;
  }
  return children;
}

export default function App() {
  // Only the user profile is kept in localStorage (for instant UI on reload).
  // The session itself is in HttpOnly cookies the page cannot read.
  const [user, setUser] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('user'));
      if (saved?.token) { // pre-cookie session: discard it and force a fresh login
        localStorage.removeItem('user');
        localStorage.removeItem('selectedVehicle');
        return null;
      }
      return saved;
    } catch {
      return null;
    }
  });

  function clearSession() {
    localStorage.removeItem('user');
    localStorage.removeItem('selectedVehicle');
    localStorage.removeItem(AUTH_REFRESHED_AT);
    setUser(null);
  }

  function handleLogin(userData) {
    localStorage.removeItem(AUTH_REFRESHED_AT); // fresh session: never skip its first refresh
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
  }

  function handleLogout() {
    clearSession(); // UI goes to login at once
    // Let any in-flight refresh land first, so its Set-Cookie can't re-create
    // the cookies after logout has cleared them.
    waitForRefresh()
      .then(() => api.post('/api/auth/logout'))
      .catch(() => { /* cookies cleared server-side when reachable */ });
  }

  // Confirm the cookie session on load (the 401 interceptor refreshes it if needed).
  useEffect(() => {
    if (!user) return;
    api.get('/api/auth/me').catch(() => { /* interceptor signals logout on a dead session */ });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Session ended somewhere (refresh failed in the interceptor or a stream).
  useEffect(() => {
    window.addEventListener('auth:logout', clearSession);
    return () => window.removeEventListener('auth:logout', clearSession);
  }, []);

  // Logged out in another tab: follow it (that tab already posted the logout).
  useEffect(() => {
    const onStorage = e => {
      if (e.key === 'user' && e.newValue === null) setUser(null);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Renew the 15-minute access cookie before it expires, so a page that only
  // has a live stream open never rides the token to expiry.
  useEffect(() => {
    if (!user) return;
    const t = setInterval(() => {
      refreshAccessToken().catch(e => {
        if (e.response?.status === 401 || e.response?.status === 400) clearSession();
      });
    }, 12 * 60_000);
    return () => clearInterval(t);
  }, [user]);

  return (
    <ErrorBoundary>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route
            path="/"
            element={
              user ? (
                <Navigate to={user.role === 'admin' ? '/admin' : '/dashboard'} replace />
              ) : (
                <LoginModal onLogin={handleLogin} />
              )
            }
          />

          <Route path="/admin" element={
            <ProtectedLayout user={user} allowedRoles={['admin']}>
              <AdminDashboard user={user} onLogout={handleLogout} />
            </ProtectedLayout>
          } />

          <Route path="/dashboard" element={
            <ProtectedLayout user={user} allowedRoles={['customer']}>
              <CustomerDashboard user={user} onLogout={handleLogout} />
            </ProtectedLayout>
          } />

          <Route path="/vehicle/:id" element={
            <ProtectedLayout user={user}>
              <VehicleDetails user={user} onLogout={handleLogout} />
            </ProtectedLayout>
          } />

          <Route path="/masters/customers" element={
            <ProtectedLayout user={user} allowedRoles={['admin']}>
              <CustomerMaster user={user} onLogout={handleLogout} />
            </ProtectedLayout>
          } />

          <Route path="/masters/vehicles" element={
            <ProtectedLayout user={user} allowedRoles={['admin']}>
              <VehicleMaster user={user} onLogout={handleLogout} />
            </ProtectedLayout>
          } />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
