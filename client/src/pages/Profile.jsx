import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { fromMgdl, toMgdl, unitLabel } from '../utils.js';
import TwoFactorCard from '../components/TwoFactorCard.jsx';
import SessionsCard from '../components/SessionsCard.jsx';
import RemindersCard from '../components/RemindersCard.jsx';

export default function Profile({ user, onUserUpdate, onLogout }) {
  const [profile, setProfile] = useState(null);
  const [linkedDoctors, setLinkedDoctors] = useState([]);
  const [followers, setFollowers] = useState([]);
  const [audit, setAudit] = useState([]);
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [passwordNotice, setPasswordNotice] = useState(null);

  const [doctorCodeInput, setDoctorCodeInput] = useState('');
  const [linkNotice, setLinkNotice] = useState(null);
  const [copied, setCopied] = useState('');
  const [followerLabel, setFollowerLabel] = useState('Family');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteNotice, setDeleteNotice] = useState(null);

  useEffect(() => {
    loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadProfile() {
    try {
      const [profileResult, followerResult, auditResult] = await Promise.all([
        api('/profile'),
        api('/followers'),
        api('/profile/audit'),
      ]);
      const userData = profileResult.user;
      setProfile(userData);
      setLinkedDoctors(profileResult.linkedDoctors);
      setFollowers(followerResult.links);
      setAudit(auditResult.entries);
      setForm({
        name: userData.name,
        unit: userData.preferredUnit,
        targetMin: String(fromMgdl(userData.targetMin, userData.preferredUnit)),
        targetMax: String(fromMgdl(userData.targetMax, userData.preferredUnit)),
        lowAlert: String(fromMgdl(userData.lowAlertThreshold, userData.preferredUnit)),
        reminderEnabled: userData.reminderEnabled,
        alertsEnabled: userData.alertsEnabled,
        emailReminders: userData.emailReminders,
      });
    } catch (err) {
      if (err.status === 401) return onLogout();
      setNotice({ type: 'error', text: err.message });
    }
  }

  function updateForm(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  function handleUnitChange(event) {
    const nextUnit = event.target.value;
    setForm((current) => {
      const convert = (raw) => {
        const mgdl = toMgdl(raw, current.unit);
        return mgdl === null ? '' : String(fromMgdl(mgdl, nextUnit));
      };
      return {
        ...current,
        unit: nextUnit,
        targetMin: convert(current.targetMin),
        targetMax: convert(current.targetMax),
        lowAlert: convert(current.lowAlert),
      };
    });
  }

  async function handleSaveDetails(event) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const body = {
        name: form.name,
        preferredUnit: form.unit,
        reminderEnabled: form.reminderEnabled,
        alertsEnabled: form.alertsEnabled,
        emailReminders: form.emailReminders,
      };
      const min = form.targetMin === '' ? null : toMgdl(form.targetMin, form.unit);
      const max = form.targetMax === '' ? null : toMgdl(form.targetMax, form.unit);
      const low = form.lowAlert === '' ? null : toMgdl(form.lowAlert, form.unit);
      if (min !== null) body.targetMin = min;
      if (max !== null) body.targetMax = max;
      if (low !== null) body.lowAlertThreshold = low;

      const result = await api('/profile', { method: 'PUT', body });
      setProfile(result.user);
      onUserUpdate(result.user);
      setNotice({ type: 'success', text: 'Profile saved.' });
    } catch (err) {
      if (err.status === 401) return onLogout();
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePassword(event) {
    event.preventDefault();
    setPasswordNotice(null);
    if (passwords.newPassword !== passwords.confirm) {
      setPasswordNotice({ type: 'error', text: 'The new passwords do not match.' });
      return;
    }
    try {
      await api('/profile/password', {
        method: 'PUT',
        body: { currentPassword: passwords.currentPassword, newPassword: passwords.newPassword },
      });
      setPasswords({ currentPassword: '', newPassword: '', confirm: '' });
      setPasswordNotice({ type: 'success', text: 'Password updated.' });
    } catch (err) {
      if (err.status === 401) return onLogout();
      setPasswordNotice({ type: 'error', text: err.message });
    }
  }

  async function handleLinkDoctor(event) {
    event.preventDefault();
    setLinkNotice(null);
    try {
      const result = await api('/doctor/link', {
        method: 'POST',
        body: { code: doctorCodeInput.trim() },
      });
      setDoctorCodeInput('');
      setLinkNotice({ type: 'success', text: `Connected to ${result.doctor.name}.` });
      const links = await api('/doctor/links');
      setLinkedDoctors(links.doctors);
    } catch (err) {
      if (err.status === 401) return onLogout();
      setLinkNotice({ type: 'error', text: err.message });
    }
  }

  async function handleUnlink(doctor) {
    if (!window.confirm(`Disconnect from ${doctor.name}?`)) return;
    try {
      await api(`/doctor/links/${doctor.id}`, { method: 'DELETE' });
      setLinkedDoctors((current) => current.filter((item) => item.id !== doctor.id));
    } catch (err) {
      setLinkNotice({ type: 'error', text: err.message });
    }
  }

  async function handleCreateFollower(event) {
    event.preventDefault();
    try {
      const result = await api('/followers', {
        method: 'POST',
        body: { label: followerLabel.trim() || 'Caregiver' },
      });
      setFollowers((current) => [result.link, ...current]);
    } catch (err) {
      if (err.status === 401) return onLogout();
      setNotice({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteFollower(link) {
    if (!window.confirm(`Revoke the "${link.label}" follow link?`)) return;
    try {
      await api(`/followers/${link.id}`, { method: 'DELETE' });
      setFollowers((current) => current.filter((item) => item.id !== link.id));
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  }

  async function handleCopy(text, key) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(''), 1500);
    } catch {
      setCopied('');
    }
  }

  async function handleDeleteAccount(event) {
    event.preventDefault();
    setDeleteNotice(null);
    if (!window.confirm('Delete your account and all your data? This cannot be undone.')) return;
    try {
      await api('/profile', { method: 'DELETE', body: { password: deletePassword } });
      onLogout();
    } catch (err) {
      if (err.status === 401) return onLogout();
      setDeleteNotice({ type: 'error', text: err.message });
    }
  }

  if (!profile || !form) {
    return (
      <div className="page-panel">
        <p className="muted">Loading profile…</p>
        {notice?.type === 'error' && (
          <p className="alert" role="alert">
            {notice.text}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="page-panel narrow">
      <section className="card">
        <div className="page-head">
          <div>
            <h2>Profile</h2>
            <p className="muted small">
              {profile.email} · {profile.role === 'doctor' ? 'Doctor account' : 'Patient account'}
            </p>
          </div>
        </div>

        <form className="form" onSubmit={handleSaveDetails}>
          <label className="field">
            <span>Name</span>
            <input type="text" value={form.name} onChange={updateForm('name')} required />
          </label>

          <div className="reading-form-row">
            <label className="field">
              <span>Preferred unit</span>
              <select value={form.unit} onChange={handleUnitChange}>
                <option value="mgdl">mg/dl</option>
                <option value="mmol">mmol/L</option>
              </select>
            </label>
            <div className="field checkbox-field">
              <span>Daily reminder</span>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={form.reminderEnabled}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, reminderEnabled: event.target.checked }))
                  }
                />
                Send me a reminder when I log fewer than 4 readings
              </label>
            </div>
          </div>

          <div className="reading-form-row three">
            <label className="field">
              <span>Target min ({unitLabel(form.unit)})</span>
              <input
                type="number"
                step="any"
                min="0"
                value={form.targetMin}
                onChange={updateForm('targetMin')}
              />
            </label>
            <label className="field">
              <span>Target max ({unitLabel(form.unit)})</span>
              <input
                type="number"
                step="any"
                min="0"
                value={form.targetMax}
                onChange={updateForm('targetMax')}
              />
            </label>
            <label className="field">
              <span>Low alert ({unitLabel(form.unit)})</span>
              <input
                type="number"
                step="any"
                min="0"
                value={form.lowAlert}
                onChange={updateForm('lowAlert')}
              />
            </label>
          </div>

          {notice && (
            <p className={notice.type === 'error' ? 'alert' : 'notice'} role="status">
              {notice.text}
            </p>
          )}

          <div className="form-actions">
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save profile'}
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <h3>Care team</h3>
        {profile.role === 'doctor' ? (
          <>
            <p className="muted small">
              Share this code with a patient so they can connect their account to you.
            </p>
            <div className="code-row">
              <code className="doctor-code">{profile.doctorCode}</code>
              <button
                type="button"
                className="btn small"
                onClick={() => handleCopy(profile.doctorCode, 'doctor-code')}
              >
                {copied === 'doctor-code' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="muted small">
              Connect to your doctor by entering their doctor code. They will be able to view your
              reports.
            </p>
            <form className="inline-form" onSubmit={handleLinkDoctor}>
              <input
                type="text"
                value={doctorCodeInput}
                onChange={(event) => setDoctorCodeInput(event.target.value)}
                placeholder="DOC-XXXXXX"
                aria-label="Doctor code"
              />
              <button type="submit" className="btn">
                Connect
              </button>
            </form>
            {linkNotice && (
              <p className={linkNotice.type === 'error' ? 'alert' : 'notice'} role="status">
                {linkNotice.text}
              </p>
            )}
            {linkedDoctors.length > 0 && (
              <ul className="doctor-list">
                {linkedDoctors.map((doctor) => (
                  <li key={doctor.id}>
                    <div>
                      <strong>{doctor.name}</strong>
                      <span className="muted small"> · {doctor.email}</span>
                    </div>
                    <button
                      type="button"
                      className="btn small danger"
                      onClick={() => handleUnlink(doctor)}
                    >
                      Disconnect
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="card">
        <h3>Caregiver follow links</h3>
        <p className="muted small">
          Create a read-only link a family member can open to see your recent glucose. Revoke any
          time.
        </p>
        <form className="inline-form" onSubmit={handleCreateFollower}>
          <input
            type="text"
            value={followerLabel}
            onChange={(event) => setFollowerLabel(event.target.value)}
            placeholder="Who is it for? e.g. Mum"
            aria-label="Follow link label"
            maxLength={60}
          />
          <button type="submit" className="btn">
            Create link
          </button>
        </form>
        {followers.length > 0 && (
          <ul className="doctor-list">
            {followers.map((link) => {
              const url = `${window.location.origin}/follow/${link.token}`;
              return (
                <li key={link.id}>
                  <div className="follower-info">
                    <strong>{link.label}</strong>
                    <span className="muted small link-text">{url}</span>
                  </div>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => handleCopy(url, `follow-${link.id}`)}
                    >
                      {copied === `follow-${link.id}` ? 'Copied' : 'Copy link'}
                    </button>
                    <button
                      type="button"
                      className="btn small danger"
                      onClick={() => handleDeleteFollower(link)}
                    >
                      Revoke
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card">
        <h3>Change password</h3>
        <form className="form" onSubmit={handleChangePassword}>
          <label className="field">
            <span>Current password</span>
            <input
              type="password"
              value={passwords.currentPassword}
              onChange={(event) =>
                setPasswords((current) => ({ ...current, currentPassword: event.target.value }))
              }
              autoComplete="current-password"
              required
            />
          </label>
          <div className="reading-form-row">
            <label className="field">
              <span>New password</span>
              <input
                type="password"
                value={passwords.newPassword}
                onChange={(event) =>
                  setPasswords((current) => ({ ...current, newPassword: event.target.value }))
                }
                minLength={8}
                autoComplete="new-password"
                required
              />
            </label>
            <label className="field">
              <span>Repeat new password</span>
              <input
                type="password"
                value={passwords.confirm}
                onChange={(event) =>
                  setPasswords((current) => ({ ...current, confirm: event.target.value }))
                }
                minLength={8}
                autoComplete="new-password"
                required
              />
            </label>
          </div>
          {passwordNotice && (
            <p className={passwordNotice.type === 'error' ? 'alert' : 'notice'} role="status">
              {passwordNotice.text}
            </p>
          )}
          <div className="form-actions">
            <button type="submit" className="btn primary">
              Update password
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <h3>Who has seen your data</h3>
        {audit.length === 0 ? (
          <p className="muted small">No one else has opened your reports.</p>
        ) : (
          <ul className="audit-list">
            {audit.map((entry) => (
              <li key={entry.id}>
                <span>
                  <strong>{entry.actor_name || 'Deleted user'}</strong>
                  {entry.actor_role ? ` (${entry.actor_role})` : ''} · {entry.action.replace('_', ' ')}
                </span>
                <span className="muted small">
                  {new Date(entry.created_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <TwoFactorCard enabled={profile.twoFactorEnabled} onChange={loadProfile} />
      </section>

      <section className="card">
        <SessionsCard />
      </section>

      <section className="card">
        <RemindersCard />
      </section>

      <section className="card danger-zone">
        <h3>Delete account</h3>
        <p className="muted small">
          This removes your account and all readings, treatments, CGM data and links. It cannot be
          undone.
        </p>
        <form className="inline-form" onSubmit={handleDeleteAccount}>
          <input
            type="password"
            value={deletePassword}
            onChange={(event) => setDeletePassword(event.target.value)}
            placeholder="Confirm your password"
            aria-label="Password to delete account"
          />
          <button type="submit" className="btn danger" disabled={!deletePassword}>
            Delete my account
          </button>
        </form>
        {deleteNotice && (
          <p className="alert" role="alert">
            {deleteNotice.text}
          </p>
        )}
      </section>
    </div>
  );
}
