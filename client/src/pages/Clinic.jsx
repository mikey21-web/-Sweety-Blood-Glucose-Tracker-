import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatGlucose, todayISO } from '../utils.js';
import ReportCard from '../components/ReportCard.jsx';

export default function Clinic({ user, onLogout }) {
  const isStaff = user.role === 'doctor';
  const unit = user.preferredUnit;

  const [clinics, setClinics] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [patients, setPatients] = useState(null);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [date, setDate] = useState(todayISO());
  const [reports, setReports] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [createName, setCreateName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [linkCode, setLinkCode] = useState('');

  useEffect(() => {
    loadMine();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedId) {
      loadDetail(selectedId);
      loadPatients(selectedId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  useEffect(() => {
    if (!selectedPatient || !selectedId) return;
    let cancelled = false;
    setReports(null);
    Promise.all(
      ['daily', 'month-to-date', 'monthly'].map((type) =>
        api(`/clinics/${selectedId}/patients/${selectedPatient.id}/reports/${type}?date=${date}`)
      )
    )
      .then(([daily, monthToDate, monthly]) => {
        if (!cancelled) {
          setReports({ daily: daily.report, monthToDate: monthToDate.report, monthly: monthly.report });
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPatient, date, selectedId]);

  async function loadMine() {
    try {
      const data = await api('/clinics/mine');
      setClinics(data.clinics);
      setSelectedId((current) => current || data.clinics[0]?.id || null);
    } catch (err) {
      if (err.status === 401) onLogout();
      else setError(err.message);
    }
  }

  async function loadDetail(id) {
    try {
      setDetail(await api(`/clinics/${id}`));
    } catch (err) {
      if (err.status !== 401) setError(err.message);
    }
  }

  async function loadPatients(id) {
    try {
      const data = await api(`/clinics/${id}/patients`);
      setPatients(data.patients);
    } catch (err) {
      if (err.status !== 401) setError(err.message);
    }
  }

  async function createClinic(event) {
    event.preventDefault();
    setNotice(null);
    try {
      const data = await api('/clinics', { method: 'POST', body: { name: createName } });
      setCreateName('');
      setNotice({ type: 'success', text: `Clinic "${data.clinic.name}" created - code ${data.clinic.code}.` });
      await loadMine();
      setSelectedId(data.clinic.id);
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  }

  async function joinClinic(event) {
    event.preventDefault();
    setNotice(null);
    try {
      const data = await api('/clinics/join', { method: 'POST', body: { code: joinCode } });
      setJoinCode('');
      setNotice({ type: 'success', text: `Joined ${data.clinic.name}.` });
      await loadMine();
      setSelectedId(data.clinic.id);
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  }

  async function linkClinic(event) {
    event.preventDefault();
    setNotice(null);
    try {
      const data = await api('/clinics/link', { method: 'POST', body: { code: linkCode } });
      setLinkCode('');
      setNotice({ type: 'success', text: `Linked to ${data.clinic.name}.` });
      await loadMine();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  }

  async function changeRole(member, role) {
    try {
      await api(`/clinics/${selectedId}/members/${member.id}`, { method: 'PUT', body: { role } });
      await loadDetail(selectedId);
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  }

  async function removeMember(member) {
    if (!window.confirm(`Remove ${member.name} from the clinic?`)) return;
    try {
      await api(`/clinics/${selectedId}/members/${member.id}`, { method: 'DELETE' });
      await loadDetail(selectedId);
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  }

  async function removePatient(patient) {
    if (!window.confirm(`Remove ${patient.name} from the clinic?`)) return;
    try {
      await api(`/clinics/${selectedId}/patients/${patient.id}`, { method: 'DELETE' });
      if (selectedPatient?.id === patient.id) setSelectedPatient(null);
      await loadPatients(selectedId);
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  }

  const selectedClinic = clinics.find((clinic) => clinic.id === selectedId);
  const myRole = detail?.myRole || selectedClinic?.my_role;

  return (
    <div className="page-panel">
      <div className="page-head">
        <div>
          <h2>Clinic</h2>
          <p className="muted small">
            {isStaff
              ? 'Create or join a clinic, manage your team and review shared patient reports.'
              : 'Link your account to a clinic so your care team can see your reports.'}
          </p>
        </div>
      </div>

      {notice && (
        <p className={notice.type === 'error' ? 'alert' : 'notice'} role="status">
          {notice.text}
        </p>
      )}
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      {!isStaff ? (
        <>
          <section className="card">
            <h3>Connect to a clinic</h3>
            <p className="muted small">Ask your clinic for their clinic code (starts with CLN-).</p>
            <form className="inline-form" onSubmit={linkClinic}>
              <input
                type="text"
                value={linkCode}
                onChange={(event) => setLinkCode(event.target.value)}
                placeholder="CLN-XXXXXX"
                aria-label="Clinic code"
              />
              <button type="submit" className="btn" disabled={!linkCode.trim()}>
                Link
              </button>
            </form>
          </section>

          <section className="card">
            <h3>Your clinics</h3>
            {clinics.length === 0 ? (
              <p className="muted small">Not linked to a clinic yet.</p>
            ) : (
              <ul className="doctor-list">
                {clinics.map((clinic) => (
                  <li key={clinic.id}>
                    <div>
                      <strong>{clinic.name}</strong>
                      <span className="muted small"> · {clinic.code}</span>
                    </div>
                    <span className="flag">{clinic.my_role}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : (
        <>
          <div className="layout">
            <section className="card">
              <h3>Create a clinic</h3>
              <form className="inline-form" onSubmit={createClinic}>
                <input
                  type="text"
                  value={createName}
                  onChange={(event) => setCreateName(event.target.value)}
                  placeholder="Clinic name"
                  aria-label="Clinic name"
                  maxLength={100}
                />
                <button type="submit" className="btn" disabled={createName.trim().length < 2}>
                  Create
                </button>
              </form>
            </section>
            <section className="card">
              <h3>Join a clinic</h3>
              <form className="inline-form" onSubmit={joinClinic}>
                <input
                  type="text"
                  value={joinCode}
                  onChange={(event) => setJoinCode(event.target.value)}
                  placeholder="CLN-XXXXXX"
                  aria-label="Clinic code to join"
                />
                <button type="submit" className="btn" disabled={!joinCode.trim()}>
                  Join
                </button>
              </form>
            </section>
          </div>

          {clinics.length > 0 && (
            <section className="card">
              <div className="page-head">
                <h3>My clinics</h3>
              </div>
              <div className="patient-list">
                {clinics.map((clinic) => (
                  <button
                    key={clinic.id}
                    type="button"
                    className={selectedId === clinic.id ? 'patient-chip active' : 'patient-chip'}
                    onClick={() => {
                      setSelectedId(clinic.id);
                      setSelectedPatient(null);
                      setReports(null);
                    }}
                  >
                    <strong>{clinic.name}</strong>
                    <span className="muted small">
                      {clinic.code} · {clinic.member_count} member(s) · {clinic.patient_count} patient(s) · you are {clinic.my_role}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {detail && (
            <div className="layout">
              <section className="card">
                <header className="report-head">
                  <h3>{detail.clinic.name}</h3>
                  <span className="doctor-code">{detail.clinic.code}</span>
                </header>
                <p className="muted small">Your role: {myRole}</p>

                <h3 className="subhead">Team</h3>
                <ul className="doctor-list">
                  {detail.members.map((member) => (
                    <li key={member.id}>
                      <div>
                        <strong>{member.name}</strong>
                        <span className="muted small"> · {member.email}</span>
                        <div className="flag-row">
                          <span className="flag">{member.role}</span>
                        </div>
                      </div>
                      {myRole === 'admin' && (
                        <div className="row-actions">
                          <select
                            value={member.role}
                            onChange={(event) => changeRole(member, event.target.value)}
                            aria-label={`Role for ${member.name}`}
                          >
                            <option value="admin">admin</option>
                            <option value="doctor">doctor</option>
                            <option value="nurse">nurse</option>
                          </select>
                          <button type="button" className="btn small danger" onClick={() => removeMember(member)}>
                            Remove
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>

              <section className="card">
                <h3>Clinic patients</h3>
                {!patients ? (
                  <p className="muted">Loading…</p>
                ) : patients.length === 0 ? (
                  <div className="empty">
                    <p>No patients linked yet.</p>
                    <p className="muted">Share the clinic code {detail.clinic.code} with your patients.</p>
                  </div>
                ) : (
                  <div className="patient-list">
                    {patients.map((patient) => (
                      <button
                        key={patient.id}
                        type="button"
                        className={selectedPatient?.id === patient.id ? 'patient-chip active' : 'patient-chip'}
                        onClick={() => setSelectedPatient(patient)}
                      >
                        <span className="patient-name">
                          <strong>{patient.name}</strong>
                          {patient.attention && <span className="attention-dot" title="Needs attention" />}
                        </span>
                        <span className="muted small">
                          {patient.last_reading ? `Last ${patient.last_reading}` : 'No readings'}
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
            </div>
          )}

          {selectedPatient && (
            <section className="card">
              <div className="day-head">
                <div>
                  <h3>{selectedPatient.name}'s reports</h3>
                  <p className="muted small">{selectedPatient.email}</p>
                </div>
                <div className="row-actions">
                  <label className="date-picker">
                    <span className="muted small">Date</span>
                    <input
                      type="date"
                      value={date}
                      max={todayISO()}
                      onChange={(event) => setDate(event.target.value)}
                    />
                  </label>
                  {['admin', 'doctor'].includes(myRole) && (
                    <button type="button" className="btn small danger" onClick={() => removePatient(selectedPatient)}>
                      Remove from clinic
                    </button>
                  )}
                </div>
              </div>
              <div className="reports-panel">
                <ReportCard title="Daily report" report={reports?.daily} showReadings unit={unit} />
                <ReportCard title="Month-to-date" report={reports?.monthToDate} unit={unit} />
                <ReportCard title="Monthly (previous month)" report={reports?.monthly} unit={unit} />
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
