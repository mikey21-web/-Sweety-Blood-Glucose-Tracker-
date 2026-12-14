import { useState } from 'react';
import { api } from '../api.js';

export default function MealEstimator() {
  const [description, setDescription] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setResult(null);
    setBusy(true);
    try {
      const data = await api('/meals/estimate', {
        method: 'POST',
        body: { description },
      });
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card meal-card">
      <header className="report-head">
        <h3>Meal carb estimate</h3>
        <span className="muted small">rough, for logging - not for dosing</span>
      </header>

      <form className="form" onSubmit={handleSubmit}>
        <label className="field">
          <span>What did you eat?</span>
          <input
            type="text"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="e.g. 2 roti, dal, 1 cup rice"
            maxLength={500}
          />
        </label>

        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}

        <div className="form-actions">
          <button type="submit" className="btn" disabled={busy || !description.trim()}>
            {busy ? 'Estimating…' : 'Estimate carbs'}
          </button>
        </div>
      </form>

      {result && (
        <div className="meal-result">
          <p className="meal-total">
            ~<strong>{result.totalCarbs} g</strong> of carbs
            <span className="muted small"> · {result.source === 'ai' ? 'AI estimate' : 'food table'}</span>
          </p>
          {result.items.length > 0 && (
            <ul className="mini-list">
              {result.items.map((item, index) => (
                <li key={`${item.food}-${index}`}>
                  <span>
                    {item.quantity} × {item.food}
                    {item.serving ? ` (${item.serving})` : ''}
                  </span>
                  <strong>{item.carbs} g</strong>
                </li>
              ))}
            </ul>
          )}
          <p className="muted small">{result.note}</p>
        </div>
      )}
    </section>
  );
}
