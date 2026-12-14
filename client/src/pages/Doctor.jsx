import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatDisplayDate, formatGlucose, todayISO } from '../utils.js';
import ReportCard from '../components/ReportCard.jsx';

export default function Doctor({ user, onLogout }) {
  const [patients, setPatients] = useState(null);
  const [selected, setSelected] = useState(null);
  const [date, setDate] = useState(todayISO());
  const [reports, setReports] = useState(null);
  const [notes, setNotes] = useState([]);
  const [noteText, setNoteText] = useState('');
  const [noteNotice, setNoteNotice] = useState('');
  const [error, setError] = useState('');
  const unit = user.preferredUnit;

  useEffect(() => {
    let cancelled = false;
    api('/doctor/patients')
      .then((result) => {
        if (cancelled) return;
        setPatients(result.patients);
        if (result.patients.length > 0) setSelected(result.patients[0]);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) return onLogout();
        setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [onLogout]);

  useEffect(() => {
    if (!selected) return undefined;
    let cancelled = false;
    setReports(null);
    setError('');

    Promise.all(
      ['daily', 'month-to-date', 'monthly'].map((type) =>
        api(`/doctor/patients/${selected.id}/reports/${type}?date=${date}`)
      )
    )
      .then(([daily, monthToDate, monthly]) => {
        if (cancelled) return;
        setReports({ daily: daily.report, monthToDate: monthToDate.report, monthly: monthly.report });
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) return onLogout();
        setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [selected, date, onLogout]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setNoteNotice('');
    api(`/doctor/patients/${selected.id}/notes`)
      .then((result) => {
        if (!cancelled) setNotes(result.notes);
      })
      .catch((err) => {
        if (!cancelled && err.status !== 401) setNoteNotice(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [selected]);

  async function addNote(event) {
    event.preventDefault();
    if (!noteText.trim()) return;
    try {
      const result = await api(`/doctor/patients/${selected.id}/notes`, {
        method: 'POST',
        body: { note: noteText.trim() },
      });
      setNotes((current) => [result.note, ...current]);
      setNoteText('');
      setNoteNotice('Note saved.');
    } catch (err) {
      setNoteNotice(err.message);
    }
  }

  async function deleteNote(id) {
    if (!window.confirm('Delete this note?')) return;
    try {
      await api(`/doctor/patients/${selected.id}/notes/${id}`, { method: 'DELETE' });
      setNotes((current) => current.filter((note) => note.id !== id));
    } catch (err) {
      setNoteNotice(err.message);
    }
  }

  return (
    <div className="page-panel">
      <section className="card">
        <div className="page-head">
          <div>
            <h2>My patients</h2>
            <p className="muted small">
              Patients who connected to your doctor code - flagged when something needs a look.
            </p>
          </div>
        </div>

        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}

        {patients === null ? (
          <p className="muted">Loading patients…</p>
        ) : patients.length === 0 ? (
          <div className="empty">
            <p>No patients yet.</p>
            <p className="muted">
              Your doctor code is {user.doctorCode} - share it with a patient so they can connect.
            </p>
          </div>
        ) : (
          <div className="patient-list">
            {patients.map((patient) => (
              <button
                key={patient.id}
                type="button"
                className={selected?.id === patient.id ? 'patient-chip active' : 'patient-chip'}
                onClick={() => setSelected(patient)}
              >
                <span className="patient-name">
                  <strong>{patient.name}</strong>
                  {patient.attention && <span className="attention-dot" title="Needs attention" />}
                </span>
                <span className="muted small">
                  {patient.last_reading
                    ? `Last reading ${formatDisplayDate(patient.last_reading)}`
                    : 'No readings yet'}
                  {patient.avg_14d !== null ? ` · avg ${formatGlucose(patient.avg_14d, unit)}` : ''}
                  {patient.tir_pct !== null ? ` · TIR ${patient.tir_pct}%` : ''}
                </span>
                {patient.flags.length > 0 && (
                  <span className="flag-row">
                    {patient.flags.map((flag) => (
                      <span key={flag} className="flag">
                        {flag}
                      </span>
                    ))}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      {selected && (
        <>
          <section className="card">
            <div className="day-head">
              <div>
                <h3>{selected.name}'s reports</h3>
                <p className="muted small">{selected.email}</p>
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

            <div className="reports-panel">
              <ReportCard title="Daily report" report={reports?.daily} showReadings unit={unit} />
              <ReportCard title="Month-to-date" report={reports?.monthToDate} unit={unit} />
              <ReportCard title="Monthly (previous month)" report={reports?.monthly} unit={unit} />
            </div>
          </section>

          <section className="card">
            <h3>Clinical notes</h3>
            <p className="muted small">Private notes for you - the patient does not see these.</p>
            <form className="form" onSubmit={addNote}>
              <label className="field">
                <span>New note</span>
                <textarea
                  rows={3}
                  value={noteText}
                  onChange={(event) => setNoteText(event.target.value)}
                  maxLength={2000}
                  placeholder="e.g. Review post-lunch excursions at next visit."
                />
              </label>
              {noteNotice && (
                <p className={noteNotice === 'Note saved.' ? 'notice' : 'alert'} role="status">
                  {noteNotice}
                </p>
              )}
              <div className="form-actions">
                <button type="submit" className="btn primary" disabled={!noteText.trim()}>
                  Save note
                </button>
              </div>
            </form>

            <ul className="doctor-list">
              {notes.length === 0 && <li className="muted small">No notes yet.</li>}
              {notes.map((note) => (
                <li key={note.id}>
                  <div>
                    <p>{note.note}</p>
                    <span className="muted small">
                      {new Date(note.created_at).toLocaleString()}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn small danger"
                    onClick={() => deleteNote(note.id)}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
