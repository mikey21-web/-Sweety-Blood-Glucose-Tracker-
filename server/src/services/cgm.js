const pool = require('../db');
const { fetchNightscoutEntries } = require('../utils/nightscout');

async function insertEntries(userId, entries, source) {
  let imported = 0;
  for (let i = 0; i < entries.length; i += 200) {
    const chunk = entries.slice(i, i + 200);
    const values = [];
    const params = [];
    chunk.forEach((entry, index) => {
      const base = index * 4;
      values.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`);
      params.push(userId, entry.recordedAt, entry.value, source);
    });
    const result = await pool.query(
      `INSERT INTO cgm_entries (user_id, recorded_at, value, source)
       VALUES ${values.join(', ')}
       ON CONFLICT (user_id, recorded_at, source) DO NOTHING`,
      params
    );
    imported += result.rowCount;
  }
  return imported;
}

async function syncSource(source, userId) {
  const normalized = await fetchNightscoutEntries({
    url: source.url,
    token: source.token,
    count: 2000,
    since: source.last_synced_at || undefined,
  });
  const imported = await insertEntries(userId, normalized.entries, 'nightscout');
  await pool.query('UPDATE cgm_sources SET last_synced_at = now(), last_status = $2 WHERE id = $1', [
    source.id,
    `ok: ${imported} new entries`,
  ]);
  return { imported, skipped: normalized.skipped };
}

module.exports = { insertEntries, syncSource };
