import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api.js';
import { formatGlucose, formatShortDate } from '../utils.js';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export default function FollowPage() {
  const { token } = useParams();
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const notifiedLow = useRef(new Set());
  const notifiedHigh = useRef(new Set());
  const permissionRequested = useRef(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setRefreshing(true);
      try {
        const data = await api(`/follow/${token}`);
        if (active) {
          setSnapshot((prev) => {
            checkAlerts(data, prev);
            return data;
          });
          setError('');
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setRefreshing(false);
      }
    }
    load();
    const timer = setInterval(load, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [token]);

  function checkAlerts(next, prev) {
    if (!prev) return;
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default' && !permissionRequested.current) {
      permissionRequested.current = true;
      Notification.requestPermission().catch(() => {});
    }
    if (Notification.permission !== 'granted') return;

    const lowIds = next.todayReadings.filter((r) => r.value < 70).map((r) => r.id);
    const highIds = next.todayReadings.filter((r) => r.value > 250).map((r) => r.id);
    for (const id of lowIds) {
      if (!notifiedLow.current.has(id)) {
        notifiedLow.current.add(id);
        new Notification(`${next.patient.name} - Low glucose`, {
          body: `Reading of ${next.todayReadings.find((r) => r.id === id)?.value || '?'} mg/dl`,
          tag: `low-${id}`,
        });
      }
    }
    for (const id of highIds) {
      if (!notifiedHigh.current.has(id)) {
        notifiedHigh.current.add(id);
        new Notification(`${next.patient.name} - Very high glucose`, {
          body: `Reading of ${next.todayReadings.find((r) => r.id === id)?.value || '?'} mg/dl`,
          tag: `high-${id}`,
        });
      }
    }
  }

  if (error && !snapshot) {
    return (
      <div className="follow-screen">
        <div className="card follow-card">
          <h1>Follow view</h1>
          <p className="alert" role="alert">
            {error}
          </p>
          <p className="muted">Ask the person who shared the link to create a new one.</p>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="follow-screen">
        <div className="card follow-card">
          <h1>Follow view</h1>
          <p className="muted">Loading…</p>
        </div>
      </div>
    );
  }

  const unit = snapshot.unit || 'mgdl';
  const latest = snapshot.latest;
  const chartData = snapshot.daily.map((point) => ({
    label: formatShortDate(point.date),
    value: point.average,
  }));

  return (
    <div className="follow-screen">
      <div className="card follow-card">
        <div className="brand">
          <span className="brand-mark">S</span>
          <div>
            <h1>Following {snapshot.patient.name}</h1>
            <p className="muted small">
              Read-only view · updated {new Date(snapshot.generatedAt).toLocaleTimeString()}
              {refreshing ? ' · refreshing…' : ''}
            </p>
          </div>
        </div>

        {latest ? (
          <div className={snapshot.lowAlert ? 'follow-latest low' : 'follow-latest'}>
            <span className="follow-value">{formatGlucose(latest.value, unit)}</span>
            <span className="muted small">
              Latest {latest.slotLabel ? `· ${latest.slotLabel}` : '· sensor'} ·{' '}
              {new Date(latest.at).toLocaleString()}
            </span>
            {snapshot.lowAlert && <p className="alert">Low glucose - check on them.</p>}
            {snapshot.highAlert && <p className="alert">Very high glucose reading.</p>}
          </div>
        ) : (
          <p className="muted">No readings yet.</p>
        )}

        <div className="stats">
          <div className="stat">
            <span className="stat-label">Average · 14d</span>
            <span className="stat-value">{formatGlucose(snapshot.summary.average, unit)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">In range</span>
            <span className="stat-value">{snapshot.summary.timeInRange.percent.inRange}%</span>
          </div>
          <div className="stat">
            <span className="stat-label">GMI</span>
            <span className="stat-value">
              {snapshot.summary.gmi !== null ? `${snapshot.summary.gmi}%` : '–'}
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">Readings</span>
            <span className="stat-value">{snapshot.summary.count}</span>
          </div>
        </div>

        {chartData.length > 0 && (
          <div className="chart">
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={chartData} margin={{ top: 8, right: 10, bottom: 0, left: -18 }}>
                <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} minTickGap={20} />
                <YAxis tick={{ fontSize: 11 }} tickLine={false} width={44} />
                <Tooltip
                  formatter={(value) => [`${value} mg/dl`, 'Daily average']}
                  contentStyle={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    color: 'var(--text)',
                  }}
                />
                <Line type="monotone" dataKey="value" stroke="var(--accent)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {snapshot.todayReadings.length > 0 && (
          <div>
            <h3>Today</h3>
            <ul className="mini-list">
              {snapshot.todayReadings.map((reading) => (
                <li key={reading.id}>
                  <span>{reading.slot}</span>
                  <strong>{formatGlucose(reading.value, unit)}</strong>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="muted small">
          This page is shared by {snapshot.patient.name} for caregiving only. It is not medical
          advice. {snapshot.linkLabel ? `Link: ${snapshot.linkLabel}.` : ''}
        </p>
      </div>
    </div>
  );
}
