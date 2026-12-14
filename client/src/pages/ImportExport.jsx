import { useEffect, useState } from 'react';
import { api, apiDownload } from '../api.js';

export default function ImportExport({ onLogout }) {
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState('');
  const [nsUrl, setNsUrl] = useState('');
  const [nsToken, setNsToken] = useState('');
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cgmTotal, setCgmTotal] = useState(null);

  useEffect(() => {
    loadCgmTotal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadCgmTotal() {
    try {
      const res = await api('/cgm?limit=1');
      setCgmTotal(res.total);
    } catch (err) {
      if (err.status === 401) onLogout();
    }
  }

  async function handleFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setCsvText(await file.text());
  }

  async function importCsv() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await api('/cgm/import', {
        method: 'POST',
        body: { source: 'csv', csv: csvText },
      });
      setNotice({
        type: 'success',
        text: `Imported ${res.imported} glucose entries (${res.duplicates} duplicates, ${res.skipped} skipped).`,
      });
      setCsvText('');
      setFileName('');
      loadCgmTotal();
    } catch (err) {
      if (err.status === 401) return onLogout();
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function importNightscout() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await api('/cgm/import', {
        method: 'POST',
        body: { source: 'nightscout', url: nsUrl, token: nsToken, count: 2000 },
      });
      setNotice({
        type: 'success',
        text: `Imported ${res.imported} glucose entries from Nightscout.`,
      });
      loadCgmTotal();
    } catch (err) {
      if (err.status === 401) return onLogout();
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function exportData(kind) {
    setNotice(null);
    try {
      if (kind === 'csv') await apiDownload('/readings/export.csv', 'sweety-readings.csv');
      if (kind === 'json') await apiDownload('/export/json', 'sweety-export.json');
      if (kind === 'fhir') await apiDownload('/export/fhir', 'sweety-fhir.json');
    } catch (err) {
      if (err.status === 401) return onLogout();
      setNotice({ type: 'error', text: err.message });
    }
  }

  async function deleteAllCgm() {
    if (!window.confirm('Delete all imported CGM data? Your manual readings stay.')) return;
    try {
      const res = await api('/cgm', { method: 'DELETE' });
      setNotice({ type: 'success', text: `Deleted ${res.deleted} CGM entries.` });
      loadCgmTotal();
    } catch (err) {
      if (err.status === 401) return onLogout();
      setNotice({ type: 'error', text: err.message });
    }
  }

  return (
    <div className="page-panel">
      <div className="page-head">
        <div>
          <h2>Import &amp; export</h2>
          <p className="muted small">
            Bring in CGM data from your sensor apps, or take your data with you.
          </p>
        </div>
      </div>

      {notice && (
        <p className={notice.type === 'error' ? 'alert' : 'notice'} role="status">
          {notice.text}
        </p>
      )}

      <div className="layout">
        <section className="card">
          <h3>Import CGM data</h3>
          <p className="muted small">
            Supports Dexcom Clarity, LibreView and generic CSV exports (timestamp + glucose columns,
            mg/dl or mmol/L).
          </p>

          <form className="form" onSubmit={(event) => { event.preventDefault(); importCsv(); }}>
            <label className="field">
              <span>CSV file</span>
              <input type="file" accept=".csv,text/csv,text/plain" onChange={handleFile} />
            </label>
            {fileName && <p className="muted small">{fileName} loaded.</p>}
            <label className="field">
              <span>…or paste CSV text</span>
              <textarea
                rows={5}
                value={csvText}
                onChange={(event) => setCsvText(event.target.value)}
                placeholder="timestamp,glucose&#10;2026-10-15T08:00:00Z,110"
              />
            </label>
            <div className="form-actions">
              <button type="submit" className="btn primary" disabled={busy || !csvText.trim()}>
                {busy ? 'Importing…' : 'Import CSV'}
              </button>
            </div>
          </form>

          <hr className="divider" />

          <h3>Import from Nightscout</h3>
          <p className="muted small">
            Pulls the most recent entries from your Nightscout site. The token is your Nightscout
            access token (optional for public sites).
          </p>
          <form className="form" onSubmit={(event) => { event.preventDefault(); importNightscout(); }}>
            <label className="field">
              <span>Nightscout URL</span>
              <input
                type="url"
                value={nsUrl}
                onChange={(event) => setNsUrl(event.target.value)}
                placeholder="https://your-site.nightscout.app"
              />
            </label>
            <label className="field">
              <span>Access token (optional)</span>
              <input
                type="password"
                value={nsToken}
                onChange={(event) => setNsToken(event.target.value)}
                placeholder="Nightscout access token"
              />
            </label>
            <div className="form-actions">
              <button type="submit" className="btn" disabled={busy || !nsUrl.trim()}>
                Import from Nightscout
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <h3>Export your data</h3>
          <p className="muted small">
            Everything here belongs to you: readings, treatments, CGM entries, in open formats.
          </p>

          <div className="export-buttons">
            <button type="button" className="btn" onClick={() => exportData('csv')}>
              Readings as CSV
            </button>
            <button type="button" className="btn" onClick={() => exportData('json')}>
              Everything as JSON
            </button>
            <button type="button" className="btn" onClick={() => exportData('fhir')}>
              Clinical export (FHIR R4)
            </button>
          </div>

          <hr className="divider" />

          <h3>Imported CGM data</h3>
          <p className="muted small">
            {cgmTotal === null
              ? 'Checking…'
              : `${cgmTotal} CGM entries are stored for your account.`}
          </p>
          <button type="button" className="btn danger" onClick={deleteAllCgm}>
            Delete all CGM data
          </button>
        </section>
      </div>
    </div>
  );
}
