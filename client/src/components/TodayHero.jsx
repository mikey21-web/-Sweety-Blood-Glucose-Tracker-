import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatDisplayDate, formatGlucose } from '../utils.js';

export default function TodayHero({ unit, summary }) {
  const [latest, setLatest] = useState([]);

  useEffect(() => {
    api('/readings?limit=2')
      .then((result) => setLatest(result.readings))
      .catch(() => {});
  }, []);

  const current = latest[0];
  const previous = latest[1];
  const delta = current && previous ? current.value - previous.value : null;

  const tir = summary?.timeInRange?.percent;
  const stats = [
    { label: 'In range', value: tir ? `${tir.inRange}%` : '–' },
    { label: 'GMI', value: summary?.gmi != null ? `${summary.gmi}%` : '–' },
    {
      label: 'CV',
      value:
        summary?.coefficientOfVariation != null
          ? `${summary.coefficientOfVariation}%`
          : '–',
    },
  ];

  return (
    <section className="card hero" aria-label="Latest reading">
      <div className="hero-main">
        <div className="hero-figure">
          <span className="hero-value">
            {current ? formatGlucose(current.value, unit) : '–'}
          </span>
          <span className="hero-meta">
            {current ? (
              <>
                <strong>{current.slotLabel}</strong>
                <span>{formatDisplayDate(current.date)}</span>
              </>
            ) : (
              <span>No readings yet</span>
            )}
            {delta !== null && delta !== 0 && (
              <span className={delta > 0 ? 'hero-delta up' : 'hero-delta down'}>
                {delta > 0 ? '+' : '−'}
                {formatGlucose(Math.abs(delta), unit)} vs previous
              </span>
            )}
          </span>
        </div>

        <dl className="hero-stats">
          {stats.map((stat) => (
            <div className="hero-stat" key={stat.label}>
              <dt>{stat.label}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
