import { useEffect, useState } from 'react';
import { api } from '../api.js';

function describeAgent(userAgent) {
  if (!userAgent) return 'Unknown device';
  if (/Edg\//.test(userAgent)) return 'Microsoft Edge';
  if (/Chrome\//.test(userAgent)) return 'Chrome';
  if (/Firefox\//.test(userAgent)) return 'Firefox';
  if (/Safari\//.test(userAgent)) return 'Safari';
  if (/curl|node|axios|powershell/i.test(userAgent)) return 'API client';
  return userAgent.split(' ')[0] || 'Unknown device';
}

export default function SessionsCard() {
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      const data = await api('/profile/sessions');
      setSessions(data.sessions);
    } catch (err) {
      if (err.status !== 401) setError(err.message);
    }
  }

  async function revoke(session) {
    if (!window.confirm('Sign out this session?')) return;
    try {
      await api(`/profile/sessions/${session.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function revokeOthers() {
    if (!window.confirm('Sign out every other session?')) return;
    try {
      await api('/profile/sessions', { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="card">
      <header className="report-head">
        <h3>Active sessions</h3>
        <button type="button" className="btn small" onClick={revokeOthers}>
          Sign out other devices
        </button>
      </header>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {sessions.length === 0 ? (
        <p className="muted small">No active sessions.</p>
      ) : (
        <ul className="audit-list">
          {sessions.map((session) => (
            <li key={session.id}>
              <span>
                <strong>{describeAgent(session.user_agent)}</strong>
                {session.current && <span className="badge earned" style={{ marginLeft: 8 }}>this device</span>}
                <span className="muted small"> · since {new Date(session.created_at).toLocaleString()}</span>
              </span>
              {!session.current && (
                <button type="button" className="btn small danger" onClick={() => revoke(session)}>
                  Sign out
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
