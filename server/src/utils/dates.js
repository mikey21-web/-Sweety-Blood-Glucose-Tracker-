const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad(n) {
  return String(n).padStart(2, '0');
}

function toISODate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function todayISO(now = new Date()) {
  return toISODate(now);
}

function parseISODate(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function isRealDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const date = parseISODate(iso);
  return toISODate(date) === iso;
}

function formatDisplay(iso) {
  const date = parseISODate(iso);
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function monthToDateRange(iso) {
  return { start: `${iso.slice(0, 7)}-01`, end: iso };
}

function previousMonthRange(iso) {
  const date = parseISODate(iso);
  const first = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  const last = new Date(date.getFullYear(), date.getMonth(), 0);
  return { start: toISODate(first), end: toISODate(last) };
}

function rangeLabel(start, end) {
  const from = parseISODate(start);
  const to = parseISODate(end);
  if (start === end) return formatDisplay(start);
  if (from.getFullYear() === to.getFullYear() && from.getMonth() === to.getMonth()) {
    return `${from.getDate()} ${MONTHS[from.getMonth()]} – ${to.getDate()} ${MONTHS[to.getMonth()]} ${to.getFullYear()}`;
  }
  return `${formatDisplay(start)} – ${formatDisplay(end)}`;
}

function roundOne(value) {
  if (value === null || value === undefined) return null;
  return Math.round((Number(value) + Number.EPSILON) * 10) / 10;
}

module.exports = {
  MONTHS,
  toISODate,
  todayISO,
  parseISODate,
  isRealDate,
  formatDisplay,
  monthToDateRange,
  previousMonthRange,
  rangeLabel,
  roundOne,
};
