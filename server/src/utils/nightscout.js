const { normalizeNightscoutEntries } = require('./cgm-import');

// Shared by the manual import route and the live-sync worker.
async function fetchNightscoutEntries({ url, token, count = 1000, since }) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Please provide a valid Nightscout URL.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Please provide an http(s) Nightscout URL.');
  }
  if (parsed.hostname === '169.254.169.254') {
    throw new Error('That URL is not allowed.');
  }

  const endpoint = new URL(`${url.replace(/\/+$/, '')}/api/v1/entries.json`);
  endpoint.searchParams.set('count', String(count));
  if (since) endpoint.searchParams.set('find[date][$gte]', String(new Date(since).getTime()));
  if (token) endpoint.searchParams.set('token', token);

  let response;
  try {
    response = await fetch(endpoint, { signal: AbortSignal.timeout(10000) });
  } catch {
    throw new Error('Could not reach that Nightscout site.');
  }
  if (!response.ok) throw new Error(`Nightscout responded with HTTP ${response.status}.`);

  const normalized = normalizeNightscoutEntries(await response.json());
  return normalized;
}

module.exports = { fetchNightscoutEntries };
