import { useState } from 'react';
import { api } from '../api.js';
import { formatDisplayDate } from '../utils.js';

const TYPES = [
  { key: 'insulin', label: 'Insulin', unit: 'units' },
  { key: 'carbs', label: 'Carbs', unit: 'g' },
  { key: 'medication', label: 'Medication', unit: 'mg' },
  { key: 'exercise', label: 'Exercise', unit: 'min' },
  { key: 'weight', label: 'Weight', unit: 'kg' },
  { key: 'note', label: 'Note', unit: '' },
];

const TYPE_MAP = Object.fromEntries(TYPES.map((type) => [type.key, type]));

export default function TreatmentsPanel({ date, events, onChanged, onError }) {
  const [form, setForm] = useState({ type: 'insulin', time: '', amount: '', unit: 'units', notes: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function update(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  function changeType(event) {
    const type = event.target.value;
    setForm((current) => ({ ...current, type, unit: TYPE_MAP[type].unit }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = { type: form.type, date };
      if (form.time) body.time = form.time;
      if (form.amount !== '') body.amount = Number(form.amount);
      if (form.unit) body.unit = form.unit;
      if (form.notes.trim()) body.notes = form.notes.trim();
      await api('/events', { method: 'POST', body });
      setForm((current) => ({ ...current, time: '', amount: '', notes: '' }));
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Delete this ${TYPE_MAP[item.type]?.label || item.type} entry?`)) return;
    try {
      await api(`/events/${item.id}`, { method: 'DELETE' });
      onChanged();
    } catch (err) {
      if (err.status === 401) return onError(err);
      setError(err.message);
    }
  }

  return (
    <section className="card treatments-card">
      <header className="report-head">
        <h3>Treatments &amp; events</h3>
        <span className="muted small">{formatDisplayDate(date)}</span>
      </header>

      <form className="form treatment-form" onSubmit={handleSubmit}>
        <div className="reading-form-row">
          <label className="field">
            <span>Type</span>
            <select value={form.type} onChange={changeType}>
              {TYPES.map((type) => (
                <option key={type.key} value={type.key}>
                  {type.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Time (optional)</span>
            <input type="time" value={form.time} onChange={update('time')} />
          </label>
        </div>

        {form.type !== 'note' && (
          <div className="reading-form-row">
            <label className="field">
              <span>Amount</span>
              <input
                type="number"
                step="any"
                min="0"
                value={form.amount}
                onChange={update('amount')}
                placeholder="e.g. 10"
              />
            </label>
            <label className="field">
              <span>Unit</span>
              <input type="text" value={form.unit} onChange={update('unit')} maxLength={20} />
            </label>
          </div>
        )}

        <label className="field">
          <span>Notes (optional)</span>
          <input
            type="text"
            value={form.notes}
            onChange={update('notes')}
            maxLength={280}
            placeholder="e.g. breakfast dose"
          />
        </label>

        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}

        <div className="form-actions">
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Add entry'}
          </button>
        </div>
      </form>

      <ul className="timeline">
        {events.length === 0 && (
          <li className="empty">
            <p>Nothing logged for this day.</p>
            <p className="muted">Insulin, carbs, medication, exercise or a note.</p>
          </li>
        )}
        {events.map((item) => (
          <li key={item.id} className={`timeline-item type-${item.type}`}>
            <div>
              <span className="timeline-type">
                {TYPE_MAP[item.type]?.label || item.type}
                {item.amount !== null && item.amount !== undefined
                  ? ` · ${item.amount}${item.unit ? ` ${item.unit}` : ''}`
                  : ''}
              </span>
              {item.notes && <p className="muted small">{item.notes}</p>}
            </div>
            <div className="timeline-side">
              {item.time && <span className="muted small">{item.time}</span>}
              <button
                type="button"
                className="btn small danger"
                onClick={() => handleDelete(item)}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
