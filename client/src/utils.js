export const SLOTS = [
  { key: 'morning', label: 'Morning (fasting)', short: 'Morning' },
  { key: 'after_breakfast', label: 'After breakfast', short: 'Breakfast' },
  { key: 'after_lunch', label: 'After lunch', short: 'Lunch' },
  { key: 'after_dinner', label: 'After dinner', short: 'Dinner' },
];

const MMOL_FACTOR = 18.0182;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fromMgdl(value, unit) {
  if (value === null || value === undefined) return null;
  return unit === 'mmol' ? Math.round((value / MMOL_FACTOR) * 10) / 10 : Math.round(value * 10) / 10;
}

export function toMgdl(value, unit) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return unit === 'mmol' ? Math.round(number * MMOL_FACTOR) : Math.round(number);
}

export function unitLabel(unit) {
  return unit === 'mmol' ? 'mmol/L' : 'mg/dl';
}

export function formatGlucose(value, unit) {
  const converted = fromMgdl(value, unit);
  if (converted === null) return '–';
  return `${converted} ${unitLabel(unit)}`;
}

// Clinical colour tone for a glucose value, using the same thresholds as the
// server's time-in-range buckets (or a personal target when provided).
export function glucoseTone(value, target) {
  if (value === null || value === undefined) return 'neutral';
  const min = target?.min ?? 70;
  const max = target?.max ?? 180;
  if (value < 54) return 'very-low';
  if (value < min) return 'low';
  if (value <= max) return 'in';
  if (value <= 250) return 'high';
  return 'very-high';
}

export const TONE_LABELS = {
  'very-low': 'Very low',
  low: 'Low',
  in: 'In range',
  high: 'High',
  'very-high': 'Very high',
  neutral: 'No data',
};

export function formatShortDate(iso) {
  const [, month, day] = iso.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

export function formatDisplayDate(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

function pad(n) {
  return String(n).padStart(2, '0');
}

export function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
