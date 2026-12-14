import { useEffect, useState } from 'react';
import { api } from '../api.js';

const TYPE_LABELS = {
  hba1c: 'HbA1c',
  ketone: 'Ketones',
  systolic: 'Blood pressure (systolic)',
  diastolic: 'Blood pressure (diastolic)',
  ldl: 'LDL cholesterol',
  creatinine: 'Creatinine',
  weight: 'Weight',
};

const DEFAULT_UNITS = {
  hba1c: '%',
  ketone: 'mmol/L',
  systolic: 'mmHg',
  diastolic: 'mmHg',
  ldl: 'mg/dL',
  creatinine: 'mg/dL',
  weight: 'kg',
};

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function LabResults({ refreshKey }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ testType: 'hba1c', date: today(), value: '', unit: '%' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  async function load() {
    try {
      setData(await api('/labs'));
    } catch (err) {
      if (err.status !== 401) setError(err.message);
    }
  }

  function update(field) {
    return (event) => {
      const value = event.target.value;
      setForm((current) => ({
        ...current,
        [field]: value,
        ...(field === 'testType' ? { unit: DEFAULT_UNITS[value] || '' } : {}),
      }));
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/labs', {
        method: 'POST',
        body: {
          testType: form.testType,
          date: form.date,
          value: form.value === '' ? undefined : Number(form.value),
          unit: form.unit || undefined,
        },
      });
      setForm((current) => ({ ...current, value: '' }));
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Delete this ${TYPE_LABELS[item.testType] || item.testType} result?`)) return;
    try {
      await api(`/labs/${item.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="card labs-card">
      <header className="report-head">
        <h3>Lab results</h3>
        <span className="muted small">HbA1c, ketones, blood pressure…</span>
      </header>

      {data?.gmiComparison && (
        <p className="notice">
          Lab HbA1c {data.gmiComparison.labA1c}% ({data.gmiComparison.labDate}) vs GMI{' '}
          {data.gmiComparison.gmi}% from your readings - a difference of{' '}
          {data.gmiComparison.difference > 0 ? '+' : ''}
          {data.gmiComparison.difference}. Small differences are normal; discuss bigger ones with
          your care team.
        </p>
      )}

      <form className="form" onSubmit={handleSubmit}>
        <div className="reading-form-row three">
          <label className="field">
            <span>Test</span>
            <select value={form.testType} onChange={update('testType')}>
              {Object.entries(TYPE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Date</span>
            <input type="date" value={form.date} max={today()} onChange={update('date')} />
          </label>
          <label className="field">
            <span>Value</span>
            <input type="number" step="any" value={form.value} onChange={update('value')} placeholder="e.g. 6.4" />
          </label>
        </div>
        <div className="reading-form-row">
          <label className="field">
            <span>Unit</span>
            <input type="text" value={form.unit} onChange={update('unit')} maxLength={20} />
          </label>
          <div className="field checkbox-field">
            <span>&nbsp;</span>
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? 'Saving…' : 'Add result'}
            </button>
          </div>
        </div>
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
      </form>

      {data && data.results.length > 0 && (
        <ul className="mini-list">
          {data.results.slice(0, 8).map((item) => (
            <li key={item.id}>
              <span>
                <strong>{TYPE_LABELS[item.testType] || item.testType}</strong>{' '}
                <span className="muted small">{item.date}</span>
              </span>
              <span className="lab-actions">
                <strong>
                  {item.value} {item.unit || ''}
                </strong>
                <button type="button" className="btn small danger" onClick={() => handleDelete(item)}>
                  Delete
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {data && data.results.length === 0 && (
        <p className="muted small">No lab results yet. Add your latest HbA1c to compare it with GMI.</p>
      )}
    </section>
  );
}
