import { formatGlucose } from '../utils.js';

export default function StatsCards({ summary, days = 30, unit }) {
  const tir = summary?.timeInRange?.percent;
  const cards = [
    {
      label: `Average · ${days} days`,
      value: summary ? formatGlucose(summary.average, unit) : '–',
      hint: summary?.count ? `${summary.count} readings` : 'No readings yet',
    },
    {
      label: 'GMI (est. A1c)',
      value: summary && summary.gmi !== null ? `${summary.gmi}%` : '–',
      hint: 'Glucose management indicator',
    },
    {
      label: 'Time in range',
      value: tir ? `${tir.inRange}%` : '–',
      hint: 'Clinical goal above 70%',
    },
    {
      label: 'Variability (CV)',
      value: summary && summary.coefficientOfVariation !== null ? `${summary.coefficientOfVariation}%` : '–',
      hint: 'Goal 36% or less',
    },
    {
      label: 'GRI',
      value: summary ? `${summary.gri.score} · zone ${summary.gri.zone}` : '–',
      hint: 'Risk index, lower is better',
    },
    {
      label: 'Lowest / highest',
      value: summary?.count
        ? `${formatGlucose(summary.lowest, unit)} / ${formatGlucose(summary.highest, unit)}`
        : '–',
      hint: 'In the selected period',
    },
  ];

  return (
    <div className="stat-cards">
      {cards.map((card) => (
        <div className="card metric" key={card.label}>
          <span className="metric-label">{card.label}</span>
          <span className="metric-value">{card.value}</span>
          <span className="metric-hint">{card.hint}</span>
        </div>
      ))}
    </div>
  );
}
