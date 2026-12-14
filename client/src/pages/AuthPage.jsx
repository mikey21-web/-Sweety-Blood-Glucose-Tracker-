import { useState } from 'react';
import { api } from '../api.js';

export default function AuthPage({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'patient' });
  const [totpCode, setTotpCode] = useState('');
  const [totpRequired, setTotpRequired] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function update(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  function switchMode(next) {
    setMode(next);
    setTotpRequired(false);
    setTotpCode('');
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (totpRequired) {
        const data = await api('/auth/login', {
          method: 'POST',
          body: { email: form.email, password: form.password, totpCode },
        });
        onAuth(data);
        return;
      }

      const path = mode === 'login' ? '/auth/login' : '/auth/register';
      const body =
        mode === 'login'
          ? { email: form.email, password: form.password }
          : { name: form.name, email: form.email, password: form.password, role: form.role };
      const data = await api(path, { method: 'POST', body });

      if (data.twoFactorRequired) {
        setTotpRequired(true);
        return;
      }

      onAuth(data);
    } catch (err) {
      if (err.twoFactorRequired) {
        setTotpRequired(true);
        return;
      }
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-split">
      <aside className="auth-hero">
        <div className="auth-hero-brand">
          <span className="brand-mark">S</span>
          <span>Sweety</span>
        </div>

        <div className="auth-hero-copy">
          <h1>Blood glucose tracking your doctor can actually see.</h1>
          <p className="auth-hero-sub">
            Four readings a day, clinical reports, and caregiver links. Free and self-hostable.
          </p>
        </div>

        <p className="auth-hero-foot">Not a medical device. For tracking and education, not diagnosis.</p>
      </aside>

      <main className="auth-panel">
        <div className="auth-form-wrap">
          <div className="auth-form-head">
            <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
            <p className="muted">
              {mode === 'login'
                ? 'Log in to see your readings and reports.'
                : 'Four readings a day is all you need to start.'}
            </p>
          </div>

          <div className="tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'tab active' : 'tab'}
              onClick={() => switchMode('login')}
            >
              Log in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'tab active' : 'tab'}
              onClick={() => switchMode('register')}
            >
              Sign up
            </button>
          </div>

          <form onSubmit={handleSubmit} className="form">
            {mode === 'register' && (
              <>
                <label className="field">
                  <span>Name</span>
                  <input
                    type="text"
                    value={form.name}
                    onChange={update('name')}
                    placeholder="Your name"
                    autoComplete="name"
                    required
                  />
                </label>
                <label className="field">
                  <span>I am a</span>
                  <select value={form.role} onChange={update('role')}>
                    <option value="patient">Patient</option>
                    <option value="doctor">Doctor</option>
                  </select>
                </label>
              </>
            )}

            <label className="field">
              <span>Email</span>
              <input
                type="email"
                value={form.email}
                onChange={update('email')}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>

            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={form.password}
                onChange={update('password')}
                placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                minLength={mode === 'register' ? 8 : undefined}
                required
              />
            </label>

            {totpRequired && (
              <label className="field">
                <span>6-digit code from authenticator app</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={totpCode}
                  onChange={(event) => setTotpCode(event.target.value)}
                  maxLength={6}
                  placeholder="123456"
                  autoComplete="one-time-code"
                  required
                />
              </label>
            )}

            {error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="btn primary btn-block" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
            </button>
          </form>

          <p className="muted small auth-switch">
            {mode === 'login'
              ? 'New here? Choose "Sign up" above.'
              : 'Already have an account? Choose "Log in".'}
          </p>
        </div>
      </main>
    </div>
  );
}
