import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SLOTS, fromMgdl, unitLabel } from '../utils.js';

export default function SlotChart({ slots, unit }) {
  const data = (slots || [])
    .filter((entry) => entry.average !== null)
    .map((entry) => ({
      label: SLOTS.find((slot) => slot.key === entry.slot)?.short || entry.slot,
      value: fromMgdl(entry.average, unit),
    }));

  return (
    <section className="card chart-card">
      <header className="report-head">
        <h3>Average by time slot</h3>
        <span className="muted small">last 30 days</span>
      </header>
      {data.length === 0 ? (
        <div className="empty">
          <p>No readings yet.</p>
          <p className="muted">Add a few readings to compare your slots.</p>
        </div>
      ) : (
        <div className="chart">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data} margin={{ top: 6, right: 10, bottom: 0, left: -18 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} />
              <YAxis tick={{ fontSize: 11 }} tickLine={false} width={44} />
              <Tooltip
                cursor={{ fill: 'var(--chart-cursor)' }}
                formatter={(value) => [`${value} ${unitLabel(unit)}`, 'Average']}
                contentStyle={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  color: 'var(--text)',
                }}
              />
              <Bar dataKey="value" fill="var(--accent)" radius={[6, 6, 0, 0]} maxBarSize={46} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
