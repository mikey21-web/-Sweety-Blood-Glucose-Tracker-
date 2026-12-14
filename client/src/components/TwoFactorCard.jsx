import { useState } from 'react';
import { api } from '../api.js';

export default function TwoFactorCard({ enabled, onChange }) {
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  async function startSetup() {
    setBusy(true);
    setNotice(null);
    try {
      setSetup(await api('/profile/2fa/setup', { method: 'POST' }));
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function enable(event) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await api('/profile/2fa/enable', { method: 'POST', body: { code } });
      setSetup(null);
      setCode('');
      setNotice({ type: 'success', text: 'Two-factor authentication enabled.' });
      onChange();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function disable(event) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await api('/profile/2fa/disable', { method: 'POST', body: { password } });
      setPassword('');
      setNotice({ type: 'success', text: 'Two-factor authentication disabled.' });
      onChange();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h3>Two-factor authentication</h3>
      <p className="muted small">
        Add a one-time code from an authenticator app (Google Authenticator, 1Password, Authy…) when
        you log in.
      </p>

      {notice && (
        <p className={notice.type === 'error' ? 'alert' : 'notice'} role="status">
          {notice.text}
        </p>
      )}

      {enabled ? (
        <form className="inline-form" onSubmit={disable}>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Confirm your password"
            aria-label="Password to disable 2FA"
          />
          <button type="submit" className="btn danger" disabled={busy || !password}>
            Disable 2FA
          </button>
        </form>
      ) : setup ? (
        <form className="form" onSubmit={enable}>
          <div className="twofa-setup">
            <img src={setup.qrDataUrl} alt="Two-factor setup QR code" width="180" height="180" />
            <div>
              <p className="muted small">Scan the QR code, or type this secret manually:</p>
              <code className="doctor-code">{setup.secret}</code>
              <label className="field" style={{ marginTop: 12 }}>
                <span>Enter the 6-digit code</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  maxLength={6}
                  placeholder="123456"
                />
              </label>
            </div>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn primary" disabled={busy || code.length < 6}>
              Enable 2FA
            </button>
            <button type="button" className="btn ghost" onClick={() => setSetup(null)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="form-actions">
          <button type="button" className="btn" onClick={startSetup} disabled={busy}>
            Set up 2FA
          </button>
        </div>
      )}
    </section>
  );
}
