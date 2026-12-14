import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { formatGlucose } from '../utils.js';

const SLOT_HOURS = { morning: 7, after_breakfast: 9, after_lunch: 14, after_dinner: 20 };
const EVENT_ICONS = {
  insulin: 'I',
  carbs: 'C',
  medication: 'M',
  exercise: 'E',
  weight: 'W',
  note: 'N',
};

function timeLabel(iso) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export default function Timeline({ date, unit, refreshKey }) {
  const [readings, setReadings] = useState([]);
  const [events, setEvents] = useState([]);
  const [cgm, setCgm] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api(`/readings?date=${date}&limit=100`),
      api(`/events?date=${date}`),
      api(`/cgm?from=${date}&to=${date}&limit=1000`),
    ])
      .then(([readingList, eventList, cgmList]) => {
        if (cancelled) return;
        setReadings(readingList.readings);
        setEvents(eventList.events);
        setCgm(cgmList.entries);
        setError('');
      })
      .catch((err) => {
        if (!cancelled && err.status !== 401) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [date, refreshKey]);

  const items = useMemo(() => {
    const merged = [];
    for (const reading of readings) {
      const hour = SLOT_HOURS[reading.slot] ?? 12;
      merged.push({
        id: `r-${reading.id}`,
        at: new Date(`${reading.date}T${String(hour).padStart(2, '0')}:00:00`),
        kind: 'reading',
        title: reading.slotLabel,
        detail: reading.notes,
        value: reading.value,
      });
    }
    for (const event of events) {
      merged.push({
        id: `e-${event.id}`,
        at: new Date(`${event.date}T${event.time || '00:00'}:00`),
        kind: event.type,
        title:
          `${EVENT_ICONS[event.type] || '?'} ${event.type}` +
          (event.amount !== null && event.amount !== undefined
            ? ` · ${event.amount}${event.unit ? ` ${event.unit}` : ''}`
            : ''),
        detail: event.notes,
      });
    }
    return merged.sort((a, b) => a.at - b.at);
  }, [readings, events]);

  const cgmHourly = useMemo(() => {
    const byHour = new Map();
    for (const entry of cgm) {
      const hour = new Date(entry.recorded_at).getHours();
      const bucket = byHour.get(hour) || { total: 0, count: 0 };
      bucket.total += entry.value;
      bucket.count += 1;
      byHour.set(hour, bucket);
    }
    return [...byHour.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([hour, bucket]) => ({ hour, average: Math.round(bucket.total / bucket.count), count: bucket.count }));
  }, [cgm]);

  return (
    <section className="card timeline-card">
      <header className="report-head">
        <h3>Timeline</h3>
        <span className="muted small">
          {readings.length} readings · {events.length} events{ cgm.length ? ` · ${cgm.length} CGM entries` : ''}
        </span>
      </header>

      {error && <p className="alert">{error}</p>}

      {cgmHourly.length > 0 && (
        <div className="hour-strip" role="img" aria-label="Hourly average from CGM data">
          {cgmHourly.map((slot) => (
            <span
              key={slot.hour}
              className="hour-cell"
              style={{ '--intensity': Math.min(1, slot.average / 260) }}
              title={`${slot.hour}:00 · avg ${slot.average} mg/dl (${slot.count} readings)`}
            >
              {slot.hour}
            </span>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <div className="empty">
          <p>Nothing logged on this day.</p>
          <p className="muted">Add a reading or treatment and it will show here.</p>
        </div>
      ) : (
        <ol className="timeline-log">
          {items.map((item) => (
            <li key={item.id} className={`log-item kind-${item.kind}`}>
              <span className="log-time">{timeLabel(item.at)}</span>
              <span className="log-dot" aria-hidden="true" />
              <div className="log-body">
                <p>
                  <strong>{item.title}</strong>
                  {item.value !== undefined && (
                    <span className="log-value">{formatGlucose(item.value, unit)}</span>
                  )}
                </p>
                {item.detail && <p className="muted small">{item.detail}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
