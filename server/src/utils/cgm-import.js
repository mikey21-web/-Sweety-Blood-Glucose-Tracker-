const MMOL_FACTOR = 18.0182;

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ''));
}

function findTimeColumn(headers) {
  const priorities = [/^timestamp/, /device timestamp/, /^time$/, /^date$/, /date.?time/, /timestamp/];
  for (const pattern of priorities) {
    const index = headers.findIndex((header) => pattern.test(header));
    if (index !== -1) return index;
  }
  return -1;
}

function findGlucoseColumn(headers) {
  const candidates = [];
  headers.forEach((header, index) => {
    if (!/glucose|sgv|value/.test(header)) return;
    let score = 0;
    if (header.includes('historic')) score += 5;
    if (header.includes('scan')) score -= 2;
    if (header.includes('mg/dl') || header.includes('mgdl')) score += 4;
    if (header.includes('mmol')) score += 3;
    if (header === 'glucose' || header === 'sgv') score += 3;
    if (header.includes('value')) score += 1;
    candidates.push({ index, score, mmol: header.includes('mmol') });
  });
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || null;
}

function parseTimestamp(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return null;

  const cleaned = text.replace(/\u00a0/g, ' ');
  let date = new Date(cleaned);
  if (!Number.isNaN(date.getTime())) return date;

  const match = cleaned.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i
  );
  if (match) {
    const [, first, second, year, hourRaw, minute, secondPart, meridiem] = match;
    let month = Number(first);
    let day = Number(second);
    if (month > 12 && day <= 12) {
      [month, day] = [day, month];
    }
    let hour = Number(hourRaw);
    if (meridiem) {
      const upper = meridiem.toUpperCase();
      if (upper === 'PM' && hour < 12) hour += 12;
      if (upper === 'AM' && hour === 12) hour = 0;
    }
    return new Date(Number(year), month - 1, day, hour, Number(minute), Number(secondPart || 0));
  }
  return null;
}

function parseGlucoseCsv(text) {
  const rows = parseCsv(String(text || ''));
  if (rows.length < 2) {
    return { entries: [], skipped: 0, error: 'The file has no data rows.' };
  }

  const headers = rows[0].map((header) => header.trim().toLowerCase());
  const timeIndex = findTimeColumn(headers);
  const glucose = findGlucoseColumn(headers);
  // LibreView style exports put scanned readings in a separate column.
  const scanIndex = headers.findIndex(
    (header) => header.includes('scan') && header.includes('glucose')
  );

  if (timeIndex === -1) {
    return { entries: [], skipped: 0, error: 'Could not find a date/time column in the file.' };
  }
  if (!glucose) {
    return { entries: [], skipped: 0, error: 'Could not find a glucose column in the file.' };
  }

  const seen = new Set();
  const entries = [];
  let skipped = 0;

  for (const row of rows.slice(1)) {
    const when = parseTimestamp(row[timeIndex]);
    const primary = String(row[glucose.index] ?? '').trim();
    const fallback = scanIndex !== -1 ? String(row[scanIndex] ?? '').trim() : '';
    const rawValue = Number(primary !== '' ? primary : fallback);
    if (!when || Number.isNaN(rawValue) || rawValue <= 0) {
      skipped += 1;
      continue;
    }
    const value = glucose.mmol ? Math.round(rawValue * MMOL_FACTOR) : Math.round(rawValue);
    if (value < 20 || value > 600) {
      skipped += 1;
      continue;
    }
    const key = when.toISOString();
    if (seen.has(key)) {
      skipped += 1;
      continue;
    }
    seen.add(key);
    entries.push({ recordedAt: key, value });
  }

  if (entries.length === 0) {
    return { entries, skipped, error: 'No usable glucose rows were found in the file.' };
  }
  return { entries, skipped, error: null };
}

function normalizeNightscoutEntries(rawEntries) {
  const seen = new Set();
  const entries = [];
  let skipped = 0;

  for (const raw of Array.isArray(rawEntries) ? rawEntries : []) {
    const value = Number(raw.sgv ?? raw.glucose ?? raw.mbg);
    const millis = Number(raw.date);
    if (!Number.isFinite(value) || !Number.isFinite(millis) || value < 20 || value > 600) {
      skipped += 1;
      continue;
    }
    const recordedAt = new Date(millis).toISOString();
    if (seen.has(recordedAt)) {
      skipped += 1;
      continue;
    }
    seen.add(recordedAt);
    entries.push({ recordedAt, value: Math.round(value) });
  }

  return { entries, skipped };
}

module.exports = { parseCsv, parseTimestamp, parseGlucoseCsv, normalizeNightscoutEntries };
