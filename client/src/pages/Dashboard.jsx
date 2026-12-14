import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatDisplayDate, todayISO } from '../utils.js';
import ReadingForm from '../components/ReadingForm.jsx';
import ReadingList from '../components/ReadingList.jsx';
import ReportCard from '../components/ReportCard.jsx';
import StatsCards from '../components/StatsCards.jsx';
import GlucoseChart from '../components/GlucoseChart.jsx';
import SlotChart from '../components/SlotChart.jsx';
import TimeInRangeBar from '../components/TimeInRangeBar.jsx';
import AgpChart from '../components/AgpChart.jsx';
import InsightsList from '../components/InsightsList.jsx';
import Heatmap from '../components/Heatmap.jsx';
import Achievements from '../components/Achievements.jsx';
import TreatmentsPanel from '../components/TreatmentsPanel.jsx';
import MealEstimator from '../components/MealEstimator.jsx';
import AlertsBanner from '../components/AlertsBanner.jsx';
import ForecastCard from '../components/ForecastCard.jsx';
import EpisodesCard from '../components/EpisodesCard.jsx';
import IobCard from '../components/IobCard.jsx';
import Timeline from '../components/Timeline.jsx';
import CoachPanel from '../components/CoachPanel.jsx';
import LabResults from '../components/LabResults.jsx';
import OnboardingCard from '../components/OnboardingCard.jsx';
import SlotProgress from '../components/SlotProgress.jsx';
import TodayHero from '../components/TodayHero.jsx';

const EMPTY_ANALYTICS = { metrics: null, agp: null, insights: null, heatmap: null, achievements: null };

const TABS = [
  { key: 'today', label: 'Today' },
  { key: 'trends', label: 'Trends' },
  { key: 'reports', label: 'Reports' },
  { key: 'care', label: 'Care' },
];

export default function Dashboard({ user, onLogout }) {
  const [tab, setTab] = useState('today');
  const [date, setDate] = useState(todayISO());
  const [readings, setReadings] = useState([]);
  const [events, setEvents] = useState([]);
  const [reports, setReports] = useState(null);
  const [analytics, setAnalytics] = useState(EMPTY_ANALYTICS);
  const [editing, setEditing] = useState(null);
  const [pickedSlot, setPickedSlot] = useState(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const unit = user.preferredUnit;

  useEffect(() => {
    setEditing(null);
    setPickedSlot(null);
  }, [date]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    Promise.all([
      api(`/readings?date=${date}&limit=100`),
      api(`/reports/daily?date=${date}`),
      api(`/reports/month-to-date?date=${date}`),
      api(`/reports/monthly?date=${date}`),
      api('/analytics/metrics?days=30'),
      api('/analytics/agp?days=30'),
      api('/analytics/insights?days=30'),
      api('/analytics/heatmap?days=90'),
      api('/analytics/achievements'),
      api(`/events?date=${date}`),
    ])
      .then(([list, daily, monthToDate, monthly, metrics, agp, insights, heatmap, achievements, eventList]) => {
        if (cancelled) return;
        setReadings(list.readings);
        setReports({ daily, monthToDate, monthly });
        setAnalytics({
          metrics,
          agp,
          insights: insights.insights,
          heatmap: heatmap.cells,
          achievements,
        });
        setEvents(eventList.events);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) {
          onLogout();
          return;
        }
        setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [date, version, onLogout]);

  function refresh() {
    setVersion((current) => current + 1);
  }

  function focusForm() {
    document.getElementById('glucose-value-input')?.focus();
    document.getElementById('log-reading')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function handlePickSlot(slotKey) {
    const existing = readings.find((reading) => reading.slot === slotKey);
    if (existing) {
      setEditing(existing);
      setPickedSlot(null);
    } else {
      setEditing(null);
      setPickedSlot(slotKey);
    }
    focusForm();
  }

  async function handleDelete(reading) {
    if (!window.confirm(`Delete your ${reading.slotLabel} reading?`)) return;
    try {
      await api(`/readings/${reading.id}`, { method: 'DELETE' });
      if (editing?.id === reading.id) setEditing(null);
      refresh();
    } catch (err) {
      if (err.status === 401) return onLogout();
      setError(err.message);
    }
  }

  const metrics = analytics.metrics;
  const hasData = Boolean(metrics?.summary?.count);

  return (
    <div className="dashboard">
      <div className="dashboard-tabs" role="tablist" aria-label="Dashboard sections">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className="dashboard-tab"
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'today' && (
        <>
          <AlertsBanner refreshKey={version} />

          {!loading && !hasData && (
            <OnboardingCard onStartLogging={focusForm} onOpenTab={setTab} />
          )}

          {hasData && (
            <TodayHero
              unit={unit}
              summary={metrics?.summary}
              daily={metrics?.daily}
              target={metrics?.target}
            />
          )}

          <section className="card day-panel" id="log-reading">
            <div className="day-head">
              <div>
                <h2>Log a reading</h2>
                <p className="muted small">
                  {readings.length} of 4 slots logged · {formatDisplayDate(date)}
                </p>
              </div>
              <label className="date-picker">
                <span className="muted small">Date</span>
                <input
                  type="date"
                  value={date}
                  max={todayISO()}
                  onChange={(event) => setDate(event.target.value)}
                />
              </label>
            </div>

            <SlotProgress
              readings={readings}
              unit={unit}
              target={metrics?.target}
              onPick={handlePickSlot}
            />

            {error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}

            <ReadingForm
              date={date}
              editing={editing}
              readings={readings}
              pickedSlot={pickedSlot}
              onSaved={() => {
                setEditing(null);
                setPickedSlot(null);
                refresh();
              }}
              onCancelEdit={() => {
                setEditing(null);
                setPickedSlot(null);
              }}
            />

            <ReadingList
              readings={readings}
              loading={loading}
              editingId={editing?.id}
              onEdit={setEditing}
              onDelete={handleDelete}
              unit={unit}
              target={metrics?.target}
            />
          </section>
        </>
      )}

      {tab === 'trends' &&
        (hasData ? (
          <>
            <section className="overview">
              <div className="overview-head">
                <h2>The last 30 days</h2>
                <button type="button" className="btn small" onClick={() => window.print()}>
                  Print report
                </button>
              </div>
              <StatsCards summary={metrics?.summary} days={metrics?.days} unit={unit} />
              <TimeInRangeBar summary={metrics?.summary} target={metrics?.target} unit={unit} />
            </section>

            <div className="layout">
              <ForecastCard unit={unit} refreshKey={version} />
              <EpisodesCard unit={unit} refreshKey={version} />
            </div>

            <section className="charts">
              <AgpChart agp={analytics.agp} unit={unit} />
              <GlucoseChart daily={metrics?.daily} target={metrics?.target} unit={unit} />
            </section>

            <section className="charts">
              <SlotChart slots={metrics?.slots} unit={unit} />
              <Achievements data={analytics.achievements} />
            </section>

            <section className="charts">
              <Heatmap
                cells={analytics.heatmap}
                days={90}
                target={metrics?.target || { min: 70, max: 180 }}
                unit={unit}
              />
              <InsightsList insights={analytics.insights} />
            </section>
          </>
        ) : (
          <div className="card empty-state-lg">
            <h3>No trends yet</h3>
            <p className="muted">
              Log your first reading and this page fills with charts, streaks and insights.
            </p>
            <button type="button" className="btn primary" onClick={() => setTab('today')}>
              Log a reading
            </button>
          </div>
        ))}

      {tab === 'reports' && (
        <section className="reports-panel">
          <ReportCard title="Daily report" report={reports?.daily} showReadings unit={unit} />
          <ReportCard title="Month-to-date" report={reports?.monthToDate} unit={unit} />
          <ReportCard title="Monthly (previous month)" report={reports?.monthly} unit={unit} />
        </section>
      )}

      {tab === 'care' && (
        <>
          <div className="layout">
            <Timeline date={date} unit={unit} refreshKey={version} />
            <TreatmentsPanel
              date={date}
              events={events}
              onChanged={refresh}
              onError={onLogout}
            />
          </div>

          <div className="layout">
            <IobCard refreshKey={version} />
            <CoachPanel />
          </div>

          <div className="layout">
            <LabResults refreshKey={version} />
            <MealEstimator />
          </div>
        </>
      )}
    </div>
  );
}
