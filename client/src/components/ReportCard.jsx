import { formatGlucose } from '../utils.js';

export default function ReportCard({ title, report, showReadings = false, unit }) {
  return (
    <section className="card report">
      <header className="report-head">
        <h3>{title}</h3>
        <span className="report-range">{report ? report.label : '…'}</span>
      </header>

      {!report && <p className="muted">Loading…</p>}

      {report && report.summary.count === 0 && (
        <div className="empty">
          <p>No readings in this period yet.</p>
          <p className="muted">Add a reading and your report will appear here.</p>
        </div>
      )}

      {report && report.summary.count > 0 && (
        <>
          <div className="stats">
            <div className="stat">
              <span className="stat-label">Highest</span>
              <span className="stat-value">{formatGlucose(report.summary.highest, unit)}</span>
            </div>
            <div className="stat">
              <span className="stat-label">Lowest</span>
              <span className="stat-value">{formatGlucose(report.summary.lowest, unit)}</span>
            </div>
            <div className="stat">
              <span className="stat-label">Average</span>
              <span className="stat-value">{formatGlucose(report.summary.average, unit)}</span>
            </div>
            <div className="stat">
              <span className="stat-label">Readings</span>
              <span className="stat-value">{report.summary.count}</span>
              <span className="stat-unit">{report.summary.count === 1 ? 'reading' : 'readings'}</span>
            </div>
          </div>

          {showReadings && report.readings.length > 0 && (
            <ul className="mini-list">
              {report.readings.map((reading) => (
                <li key={reading.id}>
                  <span>{reading.slotLabel}</span>
                  <strong>{formatGlucose(reading.value, unit)}</strong>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
