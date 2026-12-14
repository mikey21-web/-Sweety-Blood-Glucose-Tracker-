import { formatGlucose } from '../utils.js';
import Icon from './Icon.jsx';

export default function StatsCards({ summary, days = 30, unit }) {
  const tir = summary?.timeInRange?.percent;
  const cv = summary?.coefficientOfVariation;
  const gri = summary?.gri;

  const cards = [
    {
      icon: 'droplet',
      label: `Average · ${days} days`,
      value: summary ? formatGlucose(summary.average, unit) : '–',
      hint: summary?.count ? `${summary.count} readings` : 'No readings yet',
      status: 'neutral',
    },
    {
      icon: 'heart',
      label: 'GMI (est. A1c)',
      value: summary && summary.gmi !== null ? `${summary.gmi}%` : '–',
      hint: 'Glucose management indicator',
      status: 'neutral',
    },
    {
      icon: 'chart',
      label: 'Time in range',
      value: tir ? `${tir.inRange}%` : '–',
      hint: 'Goal above 70%',
      status: tir ? (tir.inRange >= 70 ? 'good' : 'warn') : 'neutral',
    },
    {
      icon: 'activity',
      label: 'Variability (CV)',
      value: cv !== null && cv !== undefined ? `${cv}%` : '–',
      hint: 'Goal 36% or less',
      status: cv !== null && cv !== undefined ? (cv <= 36 ? 'good' : 'warn') : 'neutral',
    },
    {
      icon: 'alert',
      label: 'GRI',
      value: gri ? `${gri.score} · zone ${gri.zone}` : '–',
      hint: 'Risk index, lower is better',
      status: gri ? (gri.zone === 'A' || gri.zone === 'B' ? 'good' : 'warn') : 'neutral',
    },
    {
      icon: 'trendUp',
      label: 'Lowest / highest',
      value: summary?.count
        ? `${formatGlucose(summary.lowest, unit)} / ${formatGlucose(summary.highest, unit)}`
        : '–',
      hint: 'In the selected period',
      status: 'neutral',
    },
  ];

  return (
    <div className="stat-cards">
      {cards.map((card) => (
        <div className="card metric" key={card.label}>
          <span className="metric-top">
            <Icon name={card.icon} size={15} />
            <span className="metric-label">{card.label}</span>
          </span>
          <span className="metric-value">{card.value}</span>
          <span className={`metric-hint status-${card.status}`}>
            <span className="status-dot" aria-hidden="true" />
            {card.hint}
          </span>
        </div>
      ))}
    </div>
  );
}
