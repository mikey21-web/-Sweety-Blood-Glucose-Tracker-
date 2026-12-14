import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { SLOTS } from '../utils.js';

function firstEmptySlot(readings) {
  const filled = new Set(readings.map((reading) => reading.slot));
  return SLOTS.find((slot) => !filled.has(slot.key))?.key || SLOTS[0].key;
}

export default function ReadingForm({ date, editing, readings = [], pickedSlot, onSaved, onCancelEdit }) {
  const [slot, setSlot] = useState(pickedSlot || firstEmptySlot(readings));
  const [value, setValue] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const filledKey = readings
    .map((reading) => reading.slot)
    .sort()
    .join(',');

  useEffect(() => {
    if (editing) return;
    setSlot(pickedSlot || firstEmptySlot(readings));
    // Reset only when the day or the set of logged slots changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, filledKey, pickedSlot, editing]);

  useEffect(() => {
    if (editing) {
      setSlot(editing.slot);
      setValue(String(editing.value));
      setNotes(editing.notes || '');
      setError('');
    }
  }, [editing]);

  function reset() {
    setSlot(firstEmptySlot(readings));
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
            {SLOTS.map((option) => {
              const taken = !editing && readings.some((reading) => reading.slot === option.key);
              return (
                <option key={option.key} value={option.key} disabled={taken && option.key !== slot}>
                  {option.label}
                  {taken && option.key !== slot ? ' (logged)' : ''}
                </option>
              );
            })}
          </select>
        </label>

        <label className="field">
          <span>Glucose value (mg/dl)</span>
          <input
            id="glucose-value-input"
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
