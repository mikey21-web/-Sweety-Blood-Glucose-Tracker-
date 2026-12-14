import { useEffect, useMemo, useState } from 'react';
import { api, apiDownload } from '../api.js';
import { SLOTS, formatDisplayDate, formatGlucose } from '../utils.js';

const PAGE_SIZE = 10;

function filterParams(filters) {
  const params = new URLSearchParams();
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.slot) params.set('slot', filters.slot);
  return params;
}

export default function History({ user, onLogout }) {
  const [filters, setFilters] = useState({ from: '', to: '', slot: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ readings: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const unit = user.preferredUnit;

  const queryString = useMemo(() => {
    const params = filterParams(filters);
    params.set('page', String(page));
    params.set('limit', String(PAGE_SIZE));
    return params.toString();
  }, [filters, page]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api(`/readings?${queryString}`)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setError('');
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) return onLogout();
        setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [queryString, version, onLogout]);

  function updateFilter(field) {
    return (event) => {
      setPage(1);
      setFilters((current) => ({ ...current, [field]: event.target.value }));
    };
  }

  async function handleDelete(reading) {
    const ok = window.confirm(
      `Delete your ${reading.slotLabel} reading (${formatGlucose(reading.value, unit)})?`
    );
    if (!ok) return;
    try {
      await api(`/readings/${reading.id}`, { method: 'DELETE' });
      setVersion((current) => current + 1);
    } catch (err) {
      if (err.status === 401) return onLogout();
      setError(err.message);
    }
  }

  async function handleExport() {
    const params = filterParams(filters).toString();
    try {
      await apiDownload(`/readings/export.csv?${params}`, 'sweety-readings.csv');
    } catch (err) {
      if (err.status === 401) return onLogout();
      setError(err.message);
    }
  }

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const first = data.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const last = Math.min(page * PAGE_SIZE, data.total);

  return (
    <div className="page-panel">
      <div className="page-head">
        <div>
          <h2>Reading history</h2>
          <p className="muted small">Filter, page through and export your readings.</p>
        </div>
        <button type="button" className="btn" onClick={handleExport}>
          Export CSV
        </button>
      </div>

      <section className="card">
        <div className="filter-row">
          <label className="field">
            <span>From</span>
            <input type="date" value={filters.from} onChange={updateFilter('from')} />
          </label>
          <label className="field">
            <span>To</span>
            <input type="date" value={filters.to} onChange={updateFilter('to')} />
          </label>
          <label className="field">
            <span>Time slot</span>
            <select value={filters.slot} onChange={updateFilter('slot')}>
              <option value="">All slots</option>
              {SLOTS.map((slot) => (
                <option key={slot.key} value={slot.key}>
                  {slot.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}

        {loading ? (
          <p className="muted">Loading readings…</p>
        ) : data.readings.length === 0 ? (
          <div className="empty">
            {filters.from || filters.to || filters.slot ? (
              <>
                <p>No readings match these filters.</p>
                <p className="muted">Try a wider date range or clear the time slot.</p>
              </>
            ) : (
              <>
                <p>You have not logged any readings yet.</p>
                <p className="muted">
                  Go to Today, pick a time slot and enter your first glucose value.
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Slot</th>
                  <th>Value</th>
                  <th>Notes</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data.readings.map((reading) => (
                  <tr key={reading.id}>
                    <td>{formatDisplayDate(reading.date)}</td>
                    <td>{reading.slotLabel}</td>
                    <td className="strong">{formatGlucose(reading.value, unit)}</td>
                    <td className="muted">{reading.notes || '–'}</td>
                    <td className="row-actions">
                      <button
                        type="button"
                        className="btn small danger"
                        onClick={() => handleDelete(reading)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="pager">
          <span className="muted small">
            Showing {first}–{last} of {data.total}
          </span>
          <div className="pager-buttons">
            <button
              type="button"
              className="btn small"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </button>
            <span className="muted small">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="btn small"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
