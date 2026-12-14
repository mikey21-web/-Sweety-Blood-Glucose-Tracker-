import { useEffect, useState } from 'react';
import { api } from '../api.js';
import {
  TONE_LABELS,
  formatDisplayDate,
  formatGlucose,
  glucoseTone,
} from '../utils.js';

function Sparkline({ series, target }) {
  const points = (series || [])
    .slice(-14)
    .map((day) => day.average)
    .filter((value) => value !== null && value !== undefined);
  if (points.length < 2) return null;

  const width = 200;
  const height = 52;
  const min = Math.min(...points, target?.min ?? 70) - 10;
  const max = Math.max(...points, target?.max ?? 180) + 10;
  const x = (index) => (index / (points.length - 1)) * width;
  const y = (value) => height - ((value - min) / (max - min)) * height;
  const line = points
    .map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)} ${y(value).toFixed(1)}`)
    .join(' ');
  const bandTop = Math.max(0, y(target?.max ?? 180));
  const bandBottom = Math.min(height, y(target?.min ?? 70));

  return (
    <svg
      className="hero-spark"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Daily average over the last 14 days"
    >
      <rect
        x="0"
        y={bandTop}
        width={width}
        height={Math.max(0, bandBottom - bandTop)}
        className="hero-spark-band"
      />
      <path d={line} className="hero-spark-line" fill="none" />
    </svg>
  );
}

export default function TodayHero({ unit, summary, daily, target }) {
  const [latest, setLatest] = useState([]);

  useEffect(() => {
    api('/readings?limit=2')
      .then((result) => setLatest(result.readings))
      .catch(() => {});
  }, []);

  const current = latest[0];
  const previous = latest[1];
  const delta = current && previous ? current.value - previous.value : null;
  const tone = glucoseTone(current?.value, target);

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
          <span className={`hero-value tone-${tone}`}>
            {current ? formatGlucose(current.value, unit) : '–'}
          </span>
          <span className={`hero-chip tone-${tone}`}>{TONE_LABELS[tone]}</span>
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

        <Sparkline series={daily} target={target} />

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
