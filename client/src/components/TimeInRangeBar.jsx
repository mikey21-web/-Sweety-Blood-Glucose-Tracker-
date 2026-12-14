import { formatGlucose } from '../utils.js';

const BUCKETS = [
  { key: 'veryLow', label: 'Very low', className: 'seg-very-low', goal: 'goal <1%', met: (v) => v <= 1 },
  { key: 'low', label: 'Low', className: 'seg-low', goal: 'goal <4%', met: (v) => v <= 4 },
  { key: 'inRange', label: 'In range', className: 'seg-in', goal: 'goal >70%', met: (v) => v >= 70 },
  { key: 'high', label: 'High', className: 'seg-high', goal: 'goal <25%', met: (v) => v <= 25 },
  { key: 'veryHigh', label: 'Very high', className: 'seg-very-high', goal: 'goal <5%', met: (v) => v <= 5 },
];

export default function TimeInRangeBar({ summary, target, unit }) {
  const tir = summary?.timeInRange;
  const hasData = summary && summary.count > 0;

  return (
    <section className="card tir-card">
      <header className="report-head">
        <h3>Time in range</h3>
        <span className="muted small">
          {target
            ? `Target ${formatGlucose(target.min, unit)} – ${formatGlucose(target.max, unit)}`
            : ''}
        </span>
      </header>

      {!hasData ? (
        <p className="muted">Add readings to see how much time you spend in range.</p>
      ) : (
        <>
          <div
            className="tir-bar"
            role="img"
            aria-label={`Time in range ${tir.percent.inRange}%`}
          >
            {BUCKETS.map((bucket) =>
              tir.percent[bucket.key] > 0 ? (
                <span
                  key={bucket.key}
                  className={`tir-seg ${bucket.className}`}
                  style={{ width: `${tir.percent[bucket.key]}%` }}
                  title={`${bucket.label}: ${tir.percent[bucket.key]}%`}
                />
              ) : null
            )}
          </div>
          <div className="tir-legend">
            {BUCKETS.map((bucket) => (
              <span key={bucket.key} className="tir-legend-item">
                <span className={`tir-dot ${bucket.className}`} aria-hidden="true" />
                {bucket.label} {tir.percent[bucket.key]}%
                <span className={bucket.met(tir.percent[bucket.key]) ? 'tir-goal ok' : 'tir-goal over'}>
                  ({bucket.goal})
                </span>
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
