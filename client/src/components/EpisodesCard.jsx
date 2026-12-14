import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatGlucose } from '../utils.js';

export default function EpisodesCard({ unit, refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api('/analytics/episodes?days=30')
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setError('');
        }
      })
      .catch((err) => {
        if (!cancelled && err.status !== 401) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const summary = data?.summary;

  return (
    <section className="card episodes-card">
      <header className="report-head">
        <h3>Low / high episodes</h3>
        <span className="muted small">last 30 days</span>
      </header>

      {error && <p className="alert">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}

      {data && summary.total === 0 && (
        <div className="empty">
          <p>No out-of-range episodes in the last 30 days.</p>
          <p className="muted">Your readings stayed within your target range.</p>
        </div>
      )}

      {data && summary.total > 0 && (
        <>
          <div className="episode-chips">
            <span className="episode-chip low">
              {summary.lows} low{summary.veryLows ? ` · ${summary.veryLows} very low` : ''}
            </span>
            <span className="episode-chip high">
              {summary.highs} high{summary.veryHighs ? ` · ${summary.veryHighs} very high` : ''}
            </span>
            {summary.lowDurationMin > 0 && (
              <span className="episode-chip muted">{summary.lowDurationMin} min low in total</span>
            )}
          </div>

          <ul className="mini-list">
            {data.episodes.slice(0, 6).map((episode, index) => (
              <li key={`${episode.start}-${index}`}>
                <span className={episode.kind === 'low' ? 'episode-dot low' : 'episode-dot high'} aria-hidden="true" />
                <span className="muted">
                  {new Date(episode.start).toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}
                  {episode.durationMin > 0 ? ` · ${episode.durationMin} min` : ' · single reading'}
                </span>
                <strong>{formatGlucose(episode.extreme, unit)}</strong>
              </li>
            ))}
          </ul>
          <p className="muted small">
            Episodes group consecutive readings outside 70–180 mg/dl. Talk to your care team about
            repeated lows.
          </p>
        </>
      )}
    </section>
  );
}
