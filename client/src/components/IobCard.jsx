import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api.js';

export default function IobCard({ refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api('/analytics/iob')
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

  const series = (data?.series || []).map((point) => ({
    label: `${point.minutesAhead}m`,
    insulin: point.insulin,
    carbs: point.carbs,
  }));
  const hasData = data && (data.activeInsulin > 0 || data.activeCarbs > 0);

  return (
    <section className="card iob-card">
      <header className="report-head">
        <h3>On board</h3>
        <span className="muted small">estimated</span>
      </header>

      {error && <p className="alert">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}

      {data && !hasData && (
        <div className="empty">
          <p>Nothing on board right now.</p>
          <p className="muted">Log insulin or carbs under Treatments to see them here.</p>
        </div>
      )}

      {hasData && (
        <>
          <div className="iob-values">
            <div>
              <span className="stat-label">Insulin</span>
              <span className="metric-value">{data.activeInsulin} u</span>
            </div>
            <div>
              <span className="stat-label">Carbs</span>
              <span className="metric-value">{data.activeCarbs} g</span>
            </div>
          </div>

          <div className="chart">
            <ResponsiveContainer width="100%" height={140}>
              <BarChart data={series} margin={{ top: 4, right: 8, bottom: 0, left: -22 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} interval={3} />
                <YAxis tick={{ fontSize: 10 }} tickLine={false} width={40} />
                <Tooltip
                  cursor={{ fill: 'var(--chart-cursor)' }}
                  contentStyle={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    color: 'var(--text)',
                  }}
                />
                <Bar dataKey="insulin" name="Insulin (u)" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="carbs" name="Carbs (g)" fill="var(--high)" radius={[4, 4, 0, 0]} opacity={0.55} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <p className="muted small">{data.disclaimer}</p>
        </>
      )}
    </section>
  );
}
