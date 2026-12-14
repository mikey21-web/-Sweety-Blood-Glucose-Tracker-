import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fromMgdl, unitLabel } from '../utils.js';

function hourLabel(hour) {
  if (hour === 0) return '12am';
  if (hour < 12) return `${hour}am`;
  if (hour === 12) return '12pm';
  return `${hour - 12}pm`;
}

function AgpTooltip({ active, payload, unit }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  if (!row.count) return null;
  return (
    <div className="chart-tooltip">
      <strong>{hourLabel(row.hour)}</strong>
      <span>
        Median: {fromMgdl(row.p50, unit)} {unitLabel(unit)}
      </span>
      <span>
        25–75%: {fromMgdl(row.p25, unit)} – {fromMgdl(row.p75, unit)}
      </span>
      <span>
        5–95%: {fromMgdl(row.p5, unit)} – {fromMgdl(row.p95, unit)}
      </span>
      <span className="muted">{row.count} values</span>
    </div>
  );
}

export default function AgpChart({ agp, unit }) {
  const target = agp?.target;
  const rows = (agp?.profile || []).filter((row) => row.count > 0 && row.p50 !== null);

  const data = rows.map((row) => {
    const p5 = fromMgdl(row.p5, unit);
    const p25 = fromMgdl(row.p25, unit);
    const p50 = fromMgdl(row.p50, unit);
    const p75 = fromMgdl(row.p75, unit);
    const p95 = fromMgdl(row.p95, unit);
    return {
      ...row,
      base: p5,
      band25: Math.max(0, p25 - p5),
      band50: Math.max(0, p75 - p25),
      band95: Math.max(0, p95 - p75),
      median: p50,
    };
  });

  const maxValue = data.length
    ? Math.max(...data.map((row) => row.base + row.band25 + row.band50 + row.band95))
    : 300;
  const step = unit === 'mmol' ? 5 : 50;
  const yMax = Math.ceil((maxValue + step / 2) / step) * step;

  return (
    <section className="card chart-card">
      <header className="report-head">
        <h3>Ambulatory Glucose Profile (AGP)</h3>
        <span className="muted small">
          {agp ? `${agp.daysWithData} days · ${agp.count} values` : '…'}
        </span>
      </header>

      {data.length === 0 ? (
        <div className="empty">
          <p>No glucose data yet.</p>
          <p className="muted">Add readings or import CGM data to build your AGP.</p>
        </div>
      ) : (
        <>
          <div className="chart">
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={data} margin={{ top: 6, right: 10, bottom: 0, left: -14 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="hour"
                  ticks={[0, 3, 6, 9, 12, 15, 18, 21]}
                  tickFormatter={hourLabel}
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                />
                <YAxis domain={[0, yMax]} tick={{ fontSize: 11 }} tickLine={false} width={44} />
                {target && (
                  <ReferenceArea
                    y1={fromMgdl(target.min, unit)}
                    y2={fromMgdl(target.max, unit)}
                    fill="var(--chart-range)"
                    fillOpacity={0.55}
                    strokeOpacity={0}
                  />
                )}
                <Tooltip content={<AgpTooltip unit={unit} />} />
                <Area dataKey="base" stackId="agp" stroke="none" fill="transparent" />
                <Area
                  dataKey="band25"
                  stackId="agp"
                  stroke="none"
                  fill="var(--accent)"
                  fillOpacity={0.12}
                />
                <Area
                  dataKey="band50"
                  stackId="agp"
                  stroke="none"
                  fill="var(--accent)"
                  fillOpacity={0.28}
                />
                <Area
                  dataKey="band95"
                  stackId="agp"
                  stroke="none"
                  fill="var(--accent)"
                  fillOpacity={0.12}
                />
                <Line
                  dataKey="median"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="agp-legend muted small">
            <span>
              <span className="agp-line" /> Median
            </span>
            <span>
              <span className="agp-band dark" /> 25–75%
            </span>
            <span>
              <span className="agp-band light" /> 5–95%
            </span>
            <span>
              <span className="agp-target" /> Target range
            </span>
          </div>
        </>
      )}
    </section>
  );
}
