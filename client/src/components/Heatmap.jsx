import { formatShortDate, fromMgdl, unitLabel } from '../utils.js';

function shiftDate(iso, delta) {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + delta);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

function level(value, target) {
  if (value === null || value === undefined) return 0;
  if (value < target.min) return 4;
  if (value > target.max) return 4;
  if (value <= target.min + (target.max - target.min) * 0.5) return 1;
  if (value <= target.max) return 2;
  return 3;
}

export default function Heatmap({ cells, days = 90, target, unit }) {
  if (!cells) {
    return (
      <section className="card heatmap-card">
        <header className="report-head">
          <h3>Daily activity</h3>
        </header>
        <p className="muted">Loading…</p>
      </section>
    );
  }

  const byDate = new Map(cells.map((cell) => [cell.date, cell]));
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - (days - 1));

  const dates = [];
  for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
    dates.push(
      `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
        cursor.getDate()
      ).padStart(2, '0')}`
    );
  }

  const pad = (start.getDay() + 6) % 7;
  const cellsWithPadding = [...Array(pad).fill(null), ...dates];
  const readouts = dates.filter((date) => byDate.has(date)).length;

  return (
    <section className="card heatmap-card">
      <header className="report-head">
        <h3>Daily activity</h3>
        <span className="muted small">
          {readouts}/{days} days logged · darker means more readings
        </span>
      </header>

      <div className="heatmap" role="img" aria-label={`Calendar heatmap of the last ${days} days`}>
        {cellsWithPadding.map((date, index) => {
          if (!date) return <span key={`pad-${index}`} className="heat-cell empty-cell" />;
          const cell = byDate.get(date);
          const intensity = cell ? Math.min(4, cell.count) : 0;
          const value = cell ? fromMgdl(cell.average, unit) : null;
          return (
            <span
              key={date}
              className={`heat-cell level-${intensity} ${cell && level(cell.average, target) === 4 ? 'out-of-range' : ''}`}
              title={
                cell
                  ? `${formatShortDate(date)}: avg ${value} ${unitLabel(unit)} (${cell.count} reading${cell.count === 1 ? '' : 's'})`
                  : `${formatShortDate(date)}: no readings`
              }
            />
          );
        })}
      </div>

      <div className="heatmap-legend muted small">
        <span>Less</span>
        {[0, 1, 2, 3, 4].map((levelValue) => (
          <span key={levelValue} className={`heat-cell level-${levelValue}`} />
        ))}
        <span>More</span>
      </div>
    </section>
  );
}
