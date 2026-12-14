export default function Achievements({ data }) {
  if (!data) {
    return (
      <section className="card achievements-card">
        <header className="report-head">
          <h3>Achievements</h3>
        </header>
        <p className="muted">Loading…</p>
      </section>
    );
  }

  return (
    <section className="card achievements-card">
      <header className="report-head">
        <h3>Achievements</h3>
        <span className="muted small">
          {data.earned}/{data.total} earned
        </span>
      </header>

      <div className="streak-row">
        <div className="streak">
          <span className="streak-number">{data.streak.current}</span>
          <span className="muted small">day streak</span>
        </div>
        <div className="streak">
          <span className="streak-number">{data.streak.best}</span>
          <span className="muted small">best streak</span>
        </div>
      </div>

      <ul className="badge-list">
        {data.achievements
          .filter((badge) => badge.earned)
          .map((badge) => (
            <li key={badge.id} className="badge earned" title={badge.detail}>
              <span aria-hidden="true">✓</span>
              {badge.title}
            </li>
          ))}
      </ul>
      {data.total - data.earned > 0 && (
        <p className="muted small">{data.total - data.earned} more to unlock.</p>
      )}
    </section>
  );
}
