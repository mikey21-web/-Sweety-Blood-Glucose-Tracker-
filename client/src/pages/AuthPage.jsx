import { useState } from 'react';
import { api } from '../api.js';

function AgpArt() {
  return (
    <svg
      className="auth-hero-curve"
      viewBox="0 0 640 300"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="rgba(255, 233, 239, 0.14)" strokeWidth="1">
        {[0, 1, 2, 3, 4].map((row) => (
          <line key={row} x1="0" y1={40 + row * 55} x2="640" y2={40 + row * 55} />
        ))}
        {[0, 1, 2, 3, 4, 5, 6, 7].map((col) => (
          <line key={col} x1={col * 90} y1="20" x2={col * 90} y2="280" />
        ))}
      </g>
      <path
        d="M0 190 C 55 175, 80 205, 130 168 S 210 110, 260 140 S 340 220, 400 175 S 480 110, 530 138 S 600 165, 640 140 L 640 235 C 600 250, 560 240, 530 250 S 440 280, 400 255 S 320 230, 260 250 S 150 270, 130 245 S 60 235, 0 250 Z"
        fill="rgba(240, 101, 149, 0.14)"
      />
      <path
        d="M0 210 C 55 195, 80 225, 130 188 S 210 130, 260 160 S 340 240, 400 195 S 480 130, 530 158 S 600 185, 640 160"
        fill="none"
        stroke="rgba(240, 101, 149, 0.95)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M0 170 C 55 155, 80 185, 130 148 S 210 90, 260 120 S 340 200, 400 155 S 480 90, 530 118 S 600 145, 640 120"
        fill="none"
        stroke="rgba(240, 101, 149, 0.35)"
        strokeWidth="1.5"
        strokeDasharray="4 6"
      />
    </svg>
  );
}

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
        // Second step: submit TOTP code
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
          <p className="eyebrow">Blood glucose tracker</p>
          <h1>
            Know your numbers.
            <br />
            See the <em>pattern</em>.
          </h1>
          <p className="auth-hero-sub">
            Four readings a day, clinical-grade reports, and a care team that actually sees
            what you see.
          </p>
        </div>

        <AgpArt />

        <p className="auth-hero-foot">Not a medical device · Demo accounts are in the README</p>
      </aside>

      <main className="auth-panel">
        <div className="auth-form-wrap">
          <div className="auth-form-head">
            <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
            <p className="muted">
              {mode === 'login'
                ? 'Pick up where you left off.'
                : 'Track glucose, treatments and trends in one place.'}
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
