import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function RemindersCard() {
  const [reminders, setReminders] = useState([]);
  const [form, setForm] = useState({ kind: 'reading', label: '', timeOfDay: '20:00' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      const data = await api('/reminders');
      setReminders(data.reminders);
    } catch (err) {
      if (err.status !== 401) setError(err.message);
    }
  }

  function update(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/reminders', {
        method: 'POST',
        body: {
          kind: form.kind,
          label: form.label.trim() || undefined,
          timeOfDay: form.timeOfDay,
        },
      });
      setForm((current) => ({ ...current, label: '' }));
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(reminder) {
    try {
      await api(`/reminders/${reminder.id}`, {
        method: 'PUT',
        body: {
          kind: reminder.kind,
          label: reminder.label,
          timeOfDay: reminder.time_of_day,
          enabled: !reminder.enabled,
        },
      });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(reminder) {
    if (!window.confirm('Delete this reminder?')) return;
    try {
      await api(`/reminders/${reminder.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="card">
      <h3>Reminders</h3>
      <p className="muted small">
        The background worker checks these every 15 minutes and creates notifications (and emails
        when SMTP is configured).
      </p>

      <form className="form" onSubmit={handleSubmit}>
        <div className="reading-form-row three">
          <label className="field">
            <span>Type</span>
            <select value={form.kind} onChange={update('kind')}>
              <option value="reading">Reading</option>
              <option value="medication">Medication</option>
            </select>
          </label>
          <label className="field">
            <span>Label (optional)</span>
            <input type="text" value={form.label} onChange={update('label')} maxLength={100} placeholder="e.g. Metformin" />
          </label>
          <label className="field">
            <span>Time</span>
            <input type="time" value={form.timeOfDay} onChange={update('timeOfDay')} />
          </label>
        </div>
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Add reminder'}
          </button>
        </div>
      </form>

      {reminders.length > 0 && (
        <ul className="doctor-list">
          {reminders.map((reminder) => (
            <li key={reminder.id}>
              <div>
                <strong>
                  {reminder.time_of_day} · {reminder.kind === 'medication' ? 'Medication' : 'Reading'}
                </strong>
                {reminder.label && <span className="muted small"> · {reminder.label}</span>}
              </div>
              <div className="row-actions">
                <button type="button" className="btn small" onClick={() => toggle(reminder)}>
                  {reminder.enabled ? 'Pause' : 'Resume'}
                </button>
                <button type="button" className="btn small danger" onClick={() => remove(reminder)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
