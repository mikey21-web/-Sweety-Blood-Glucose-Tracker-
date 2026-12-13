const MMOL = 18.0182;

function attr(tag, name) {
  const match = tag.match(new RegExp(`${name}="([^"]*)"`));
  return match ? match[1] : null;
}

function parseAppleDate(text) {
  if (!text) return null;
  const match = String(text).match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})$/);
  if (!match) return null;
  const [, date, time, offsetHour, offsetMinute] = match;
  const parsed = new Date(`${date}T${time}${offsetHour}:${offsetMinute}`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

// Parses Apple Health export.xml (glucose records + workouts). The full file
// can be huge, so this works with whatever text the caller sends.
function parseAppleHealthXml(xml) {
  const text = String(xml || '');
  const glucose = [];
  const workouts = [];
  const seen = new Set();

  for (const match of text.matchAll(/<Record\s[^>]*type="HKQuantityTypeIdentifierBloodGlucose"[^>]*>/g)) {
    const tag = match[0];
    const value = Number(attr(tag, 'value'));
    const unit = attr(tag, 'unit') || 'mg/dL';
    const when = parseAppleDate(attr(tag, 'startDate'));
    if (!when || !Number.isFinite(value) || value <= 0) continue;
    const mgdl = unit.toLowerCase().includes('mmol') ? Math.round(value * MMOL) : Math.round(value);
    if (mgdl < 20 || mgdl > 600) continue;
    const key = when.toISOString();
    if (seen.has(key)) continue;
    seen.add(key);
    glucose.push({ recordedAt: key, value: mgdl });
  }

  for (const match of text.matchAll(/<Workout\s[^>]*>/g)) {
    const tag = match[0];
    const start = parseAppleDate(attr(tag, 'startDate'));
    const end = parseAppleDate(attr(tag, 'endDate'));
    const durationMin = Number(attr(tag, 'duration')) || (start && end ? (end - start) / 60000 : 0);
    if (!start || !durationMin) continue;
    const rawType = attr(tag, 'workoutActivityType') || 'Workout';
    workouts.push({
      date: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`,
      time: `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`,
      minutes: Math.round(durationMin),
      label: rawType.replace('HKWorkoutActivityType', ''),
    });
  }

  return { glucose, workouts };
}

module.exports = { parseAppleHealthXml, parseAppleDate };
