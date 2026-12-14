import { useEffect, useState } from 'react';
import { api } from '../api.js';

const PAUSE_KEY = 'sweety_paused_alerts';
const SNOOZE_KEY = 'sweety_snoozed_until';
const SNOOZE_MS = 30 * 60 * 1000;

export default function AlertsBanner({ refreshKey }) {
  const [alerts, setAlerts] = useState([]);
  const [paused, setPaused] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(PAUSE_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [snoozedUntil, setSnoozedUntil] = useState(() => Number(localStorage.getItem(SNOOZE_KEY) || 0));
  const [, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api('/alerts')
      .then((data) => {
        if (!cancelled) setAlerts(data.alerts || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  useEffect(() => {
    localStorage.setItem(PAUSE_KEY, JSON.stringify(paused));
  }, [paused]);

  useEffect(() => {
    localStorage.setItem(SNOOZE_KEY, String(snoozedUntil));
  }, [snoozedUntil]);

  // Re-render when the snooze expires.
  useEffect(() => {
    if (Date.now() >= snoozedUntil) return undefined;
    const timer = setTimeout(() => setTick((value) => value + 1), snoozedUntil - Date.now());
    return () => clearTimeout(timer);
  }, [snoozedUntil]);

  const visible = alerts.filter((alert) => !paused.includes(alert.id) && alert.level !== 'info');
  if (visible.length === 0 || Date.now() < snoozedUntil) return null;

  const top = visible[0];

  return (
    <section className={`alert-banner ${top.level}`} role="alert">
      <div className="alert-banner-text">
        <strong>{top.title}</strong>
        <p>{top.message}</p>
        {visible.length > 1 && (
          <p className="muted small">+{visible.length - 1} more alert{visible.length > 2 ? 's' : ''}</p>
        )}
      </div>
      <div className="row-actions">
        <button type="button" className="btn small" onClick={() => setSnoozedUntil(Date.now() + SNOOZE_MS)}>
          Snooze 30 min
        </button>
        <button
          type="button"
          className="btn small ghost"
          onClick={() => setPaused((current) => [...current, top.id])}
        >
          Pause this
        </button>
      </div>
    </section>
  );
}
