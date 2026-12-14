import { Link } from 'react-router-dom';

export default function OnboardingCard({ onStartLogging, onOpenTab }) {
  return (
    <section className="card onboarding" aria-labelledby="onboarding-title">
      <div className="onboarding-head">
        <span className="brand-mark" aria-hidden="true">
          S
        </span>
        <div>
          <h2 id="onboarding-title">Welcome to Sweety</h2>
          <p className="muted">
            Sweety turns your blood glucose readings into clinical reports and shares them
            with your care team. Four readings a day is enough to start.
          </p>
        </div>
      </div>

      <ol className="onboarding-steps">
        <li>
          <div className="step-copy">
            <strong>1. Log your first reading</strong>
            <span className="muted small">
              Morning fasting, after breakfast, lunch and dinner. Values are 40-600 mg/dl.
            </span>
          </div>
          <button type="button" className="btn primary small" onClick={onStartLogging}>
            Add a reading
          </button>
        </li>
        <li>
          <div className="step-copy">
            <strong>2. Already have sensor data?</strong>
            <span className="muted small">
              Import a CSV from Dexcom Clarity or LibreView, or pull from Nightscout.
            </span>
          </div>
          <Link className="btn small" to="/data">
            Import data
          </Link>
        </li>
        <li>
          <div className="step-copy">
            <strong>3. Set your targets and care team</strong>
            <span className="muted small">
              Choose your target range, connect your doctor, or create a caregiver link.
            </span>
          </div>
          <Link className="btn small" to="/profile">
            Open profile
          </Link>
        </li>
      </ol>

      {onOpenTab && (
        <div className="onboarding-map">
          <p className="muted small">What fills in as you log:</p>
          <div className="onboarding-links">
            <button type="button" className="onboarding-link" onClick={() => onOpenTab('trends')}>
              <strong>Trends</strong>
              <span className="muted small">
                AGP profile, time in range, streaks and plain-language insights.
              </span>
            </button>
            <button type="button" className="onboarding-link" onClick={() => onOpenTab('reports')}>
              <strong>Reports</strong>
              <span className="muted small">
                Daily, month-to-date and last-month summaries your doctor can read.
              </span>
            </button>
            <button type="button" className="onboarding-link" onClick={() => onOpenTab('care')}>
              <strong>Care</strong>
              <span className="muted small">
                Treatments, insulin on board, labs, coach, and doctor or caregiver sharing.
              </span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
