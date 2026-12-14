import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { SLOTS } from '../utils.js';

export default function ReadingForm({ date, editing, onSaved, onCancelEdit }) {
  const [slot, setSlot] = useState(SLOTS[0].key);
  const [value, setValue] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (editing) {
      setSlot(editing.slot);
      setValue(String(editing.value));
      setNotes(editing.notes || '');
      setError('');
    }
  }, [editing]);

  function reset() {
    setSlot(SLOTS[0].key);
    setValue('');
    setNotes('');
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = { date, slot, value: value === '' ? undefined : Number(value) };
      if (notes.trim()) body.notes = notes.trim();

      if (editing) {
        await api(`/readings/${editing.id}`, { method: 'PUT', body });
      } else {
        await api('/readings', { method: 'POST', body });
      }
      reset();
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function handleCancel() {
    reset();
    onCancelEdit();
  }

  return (
    <form className="reading-form form" onSubmit={handleSubmit} noValidate>
      <div className="reading-form-row">
        <label className="field">
          <span>Time slot</span>
          <select value={slot} onChange={(event) => setSlot(event.target.value)}>
            {SLOTS.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Glucose value (mg/dl)</span>
          <input
            type="number"
            inputMode="numeric"
            min="40"
            max="600"
            step="1"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="e.g. 110"
          />
        </label>
      </div>

      <label className="field">
        <span>Notes (optional)</span>
        <textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          maxLength={280}
          rows={2}
          placeholder="Anything worth remembering? e.g. taken after a walk"
        />
        <span className="muted small counter">{notes.length}/280</span>
      </label>

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <div className="form-actions">
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? 'Saving…' : editing ? 'Save changes' : 'Add reading'}
        </button>
        {editing && (
          <button type="button" className="btn ghost" onClick={handleCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
