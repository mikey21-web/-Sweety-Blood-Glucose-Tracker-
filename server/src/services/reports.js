const pool = require('../db');
const {
  formatDisplay,
  monthToDateRange,
  previousMonthRange,
  rangeLabel,
  roundOne,
} = require('../utils/dates');
const { slotLabel, slotIndex } = require('../utils/slots');

const RANGES = {
  daily: (date) => ({ start: date, end: date, label: formatDisplay(date) }),
  'month-to-date': (date) => {
    const { start, end } = monthToDateRange(date);
    return { start, end, label: rangeLabel(start, end) };
  },
  monthly: (date) => {
    const { start, end } = previousMonthRange(date);
    return { start, end, label: rangeLabel(start, end) };
  },
};

const RANGE_TYPES = Object.keys(RANGES);

function isRangeType(type) {
  return RANGE_TYPES.includes(type);
}

async function summarize(userId, start, end) {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS count, MAX(value) AS highest, MIN(value) AS lowest, AVG(value) AS average
     FROM readings
     WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3`,
    [userId, start, end]
  );
  const row = result.rows[0];
  return {
    count: row.count,
    highest: row.highest,
    lowest: row.lowest,
    average: roundOne(row.average),
  };
}

async function buildReport(userId, type, date) {
  const range = RANGES[type](date);
  const summary = await summarize(userId, range.start, range.end);
  const report = {
    type,
    label: range.label,
    range: { start: range.start, end: range.end },
    summary,
  };

  if (type === 'daily') {
    const result = await pool.query(
      `SELECT id, slot, value, notes FROM readings
       WHERE user_id = $1 AND reading_date = $2
       ORDER BY id ASC`,
      [userId, date]
    );
    report.readings = result.rows
      .map((row) => ({
        id: row.id,
        slot: row.slot,
        slotLabel: slotLabel(row.slot),
        value: row.value,
        notes: row.notes,
      }))
      .sort((a, b) => slotIndex(a.slot) - slotIndex(b.slot));
  }

  return report;
}

module.exports = { buildReport, isRangeType, RANGE_TYPES };
