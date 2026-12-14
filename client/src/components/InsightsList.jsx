export default function InsightsList({ insights }) {
  return (
    <section className="card insights-card">
      <header className="report-head">
        <h3>What your data says</h3>
        <span className="muted small">Last 30 days</span>
      </header>

      {!insights ? (
        <p className="muted">Loading insights…</p>
      ) : insights.length === 0 ? (
        <div className="empty">
          <p>No insights yet.</p>
          <p className="muted">Log a few readings and patterns will appear here.</p>
        </div>
      ) : (
        <ul className="insight-list">
          {insights.map((insight) => (
            <li key={insight.id} className={`insight ${insight.tone}`}>
              <span className="insight-dot" aria-hidden="true" />
              <div>
                <strong>{insight.title}</strong>
                <p className="muted">{insight.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
