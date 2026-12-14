import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function ForecastCard({ unit, refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api('/analytics/forecast')
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setError('');
        }
      })
      .catch((err) => {
        if (!cancelled && err.status !== 401) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const last = data?.points?.[data.points.length - 1];
  const in30 = data?.points?.find((point) => point.minutesAhead === 30) || last;

  return (
    <section className="card forecast-card">
      <header className="report-head">
        <h3>Right now</h3>
        <span className="muted small">30-minute outlook</span>
      </header>

      {error && <p className="alert">{error}</p>}

      {!data && !error && <p className="muted">Loading…</p>}

      {data && data.basis === 'not-enough-data' && (
        <div className="empty">
          <p>Not enough recent readings to project a trend.</p>
          <p className="muted">Log a couple of readings within a few hours of each other.</p>
        </div>
      )}

      {data && data.basis !== 'not-enough-data' && (
        <>
          <div className="forecast-now">
            <div>
              <span className="stat-label">Latest</span>
              <span className="metric-value">{formatGlucose(data.lastValue, unit)}</span>
            </div>
            <span className={`forecast-arrow ${data.slopePerMin > 0 ? 'up' : data.slopePerMin < 0 ? 'down' : 'flat'}`} aria-hidden="true">
              {data.slopePerMin > 0 ? '↗' : data.slopePerMin < 0 ? '↘' : '→'}
            </span>
            <div>
              <span className="stat-label">In 30 min</span>
              <span className="metric-value">{in30 ? formatGlucose(in30.value, unit) : '–'}</span>
            </div>
          </div>

          <ul className="mini-list">
            {data.points
              .filter((point) => point.minutesAhead % 10 === 0)
              .map((point) => (
                <li key={point.minutesAhead}>
                  <span className="muted">+{point.minutesAhead} min</span>
                  <strong>{formatGlucose(point.value, unit)}</strong>
                </li>
              ))}
          </ul>
          <p className="muted small">{data.disclaimer}</p>
        </>
      )}
    </section>
  );
}

function formatGlucose(value, unit) {
  if (value === null || value === undefined) return '–';
  if (unit === 'mmol') return `${Math.round((value / 18.0182) * 10) / 10} mmol/L`;
  return `${value} mg/dl`;
}
