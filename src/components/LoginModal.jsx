import { lazy, Suspense, useState } from 'react';
import { Eye, EyeOff, ArrowRight } from 'lucide-react';
import api from '../api';
import { useW } from '../hooks';
import ErrorBanner from '../ui/ErrorBanner';
import Footer from './Footer';

const Vehicle3D = lazy(() => import('./vehicle3d/Vehicle3D'));

export default function LoginModal({ onLogin }) {
  const wide = useW() >= 900;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;
    if (!email || !password) { setError('Please enter your email and password.'); return; }
    setError(''); setLoading(true);
    try {
      const res = await api.post('/api/auth/login', { email, password });
      onLogin(res.data.user);
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid credentials. Please try again.');
    } finally { setLoading(false); }
  }

  return (
    <>
      <div className="login">
        {wide && (
          <div className="login-show">
            <span className="wordmark" style={{ fontSize: 36 }}>VeloConnect</span>
            <p className="login-tag">Live telemetry, faults and location for every three-wheeler in your fleet.</p>
            <div className="login-stage">
              <Suspense fallback={<div className="center"><div className="spinner" /></div>}>
                <Vehicle3D soc={86} speed={14} motorTemp={45} showcase />
              </Suspense>
            </div>
          </div>
        )}
        <form className="glass login-card" onSubmit={handleSubmit} noValidate>
          {!wide && <span className="wordmark" style={{ display: 'block', marginBottom: 18 }}>VeloConnect</span>}
          <p className="eyebrow">Secure vehicle portal</p>
          <h2>Sign in</h2>
          <p className="sub" style={{ margin: '0 0 22px' }}>Use the account your fleet administrator gave you.</p>
          <div className="field">
            <label htmlFor="email">Email address</label>
            <input id="email" className="input" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="pw">
              <input id="password" className="input" type={showPw ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
              <button type="button" aria-label={showPw ? 'Hide password' : 'Show password'} onClick={() => setShowPw(p => !p)}>{showPw ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
          </div>
          {error && <div style={{ marginBottom: 14 }}><ErrorBanner message={error} /></div>}
          <button className="btn btn-primary" type="submit" disabled={loading} style={{ width: '100%', justifyContent: 'center', padding: 12 }}>
            {loading ? 'Signing in…' : <>Sign in <ArrowRight size={15} /></>}
          </button>
        </form>
      </div>
      <Footer />
    </>
  );
}
