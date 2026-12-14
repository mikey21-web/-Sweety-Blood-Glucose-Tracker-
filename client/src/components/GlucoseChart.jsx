import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatShortDate, fromMgdl, unitLabel } from '../utils.js';

export default function GlucoseChart({ daily, target, unit }) {
  const data = (daily || []).map((point) => ({
    label: formatShortDate(point.date),
    value: fromMgdl(point.average, unit),
    count: point.count,
  }));

  return (
    <section className="card chart-card">
      <header className="report-head">
        <h3>30-day trend</h3>
        <span className="muted small">daily average</span>
      </header>
      {data.length === 0 ? (
        <div className="empty">
          <p>No readings yet.</p>
          <p className="muted">Your trend line will appear here.</p>
        </div>
      ) : (
        <div className="chart">
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={data} margin={{ top: 6, right: 10, bottom: 0, left: -18 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} minTickGap={24} />
              <YAxis tick={{ fontSize: 11 }} tickLine={false} width={44} />
              {target && (
                <ReferenceArea
                  y1={fromMgdl(target.min, unit)}
                  y2={fromMgdl(target.max, unit)}
                  fill="var(--chart-range)"
                  fillOpacity={0.6}
                  strokeOpacity={0}
                />
              )}
              <Tooltip
                formatter={(value) => [`${value} ${unitLabel(unit)}`, 'Daily average']}
                contentStyle={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  color: 'var(--text)',
                }}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke="var(--accent)"
                strokeWidth={2}
                dot={{ r: 2.5 }}
                activeDot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
