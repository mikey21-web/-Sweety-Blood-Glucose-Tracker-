const pool = require('../db');
const { SLOT_KEYS, SLOT_HOURS, slotLabel } = require('../utils/slots');
const { toISODate, roundOne } = require('../utils/dates');
const {
  clinicalSummary,
  agpProfile,
  dailySeries,
  rollingAverage,
  slotAverages,
  dayStreaks,
  detectEpisodes,
  summarizeEpisodes,
  forecast: forecastSeries,
  iobCob,
} = require('../utils/stats');
const { buildInsights } = require('../utils/insights');
const { achievements } = require('../utils/achievements');

function rangeDays(days) {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - (days - 1));
  return { start: toISODate(start), end: toISODate(end) };
}

function sinceISO(daysAgo) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return toISODate(date);
}

async function getUserSettings(userId) {
  const result = await pool.query(
    'SELECT target_min, target_max, low_alert_threshold, preferred_unit FROM users WHERE id = $1',
    [userId]
  );
  return result.rows[0];
}

// Unify fingerstick readings and CGM entries into one timestamped point list.
async function loadPoints(userId, start, end) {
  const [readings, cgm] = await Promise.all([
    pool.query(
      `SELECT reading_date::text AS date, slot, value
       FROM readings
       WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3`,
      [userId, start, end]
    ),
    pool.query(
      `SELECT recorded_at, value
       FROM cgm_entries
       WHERE user_id = $1 AND recorded_at >= $2::date AND recorded_at < ($3::date + 1)`,
      [userId, start, end]
    ),
  ]);

  const points = [];
  for (const row of readings.rows) {
    points.push({
      date: row.date,
      hour: SLOT_HOURS[row.slot] ?? 12,
      slot: row.slot,
      value: row.value,
      source: 'reading',
    });
  }
  for (const row of cgm.rows) {
    const when = new Date(row.recorded_at);
    points.push({
      date: toISODate(when),
      hour: when.getHours(),
      slot: null,
      value: row.value,
      source: 'cgm',
    });
  }
  points.sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour);
  return points;
}

function fullDaysFromPoints(points) {
  const slotsByDate = new Map();
  for (const point of points) {
    if (point.source !== 'reading') continue;
    const set = slotsByDate.get(point.date) || new Set();
    set.add(point.slot);
    slotsByDate.set(point.date, set);
  }
  return [...slotsByDate.values()].filter((set) => set.size >= 4).length;
}

function averageOf(values) {
  return values.length
    ? roundOne(values.reduce((sum, value) => sum + value, 0) / values.length)
    : null;
}

async function getMetrics(userId, days = 30) {
  const { start, end } = rangeDays(days);
  const [settings, points] = await Promise.all([
    getUserSettings(userId),
    loadPoints(userId, start, end),
  ]);

  const values = points.map((point) => point.value);
  const summary = clinicalSummary(values, {
    targetMin: settings.target_min,
    targetMax: settings.target_max,
  });
  const daily = rollingAverage(dailySeries(points), 7);
  const slots = slotAverages(points, SLOT_KEYS).map((entry) => ({
    ...entry,
    label: slotLabel(entry.slot),
    short: slotLabel(entry.slot).split(' ')[0],
  }));

  const weekStart = sinceISO(6);
  const previousWeekStart = sinceISO(13);
  const weekAverage = averageOf(points.filter((p) => p.date >= weekStart).map((p) => p.value));
  const previousWeekAverage = averageOf(
    points.filter((p) => p.date >= previousWeekStart && p.date < weekStart).map((p) => p.value)
  );

  // Same-length period immediately before this one, for a like-for-like delta.
  const previousEnd = new Date(`${start}T12:00:00`);
  previousEnd.setDate(previousEnd.getDate() - 1);
  const previousStart = new Date(previousEnd);
  previousStart.setDate(previousStart.getDate() - (days - 1));
  const previousPoints = await loadPoints(
    userId,
    toISODate(previousStart),
    toISODate(previousEnd)
  );
  const previousAverage = averageOf(previousPoints.map((p) => p.value));

  return {
    days,
    range: { start, end },
    target: { min: settings.target_min, max: settings.target_max },
    lowAlertThreshold: settings.low_alert_threshold,
    summary,
    daily,
    slots,
    streak: dayStreaks([...new Set(points.map((point) => point.date))], toISODate(new Date())),
    comparison: {
      previousRange: { start: toISODate(previousStart), end: toISODate(previousEnd) },
      previousAverage,
      averageChange:
        previousAverage !== null && summary.average !== null
          ? roundOne(summary.average - previousAverage)
          : null,
      previousCount: previousPoints.length,
    },
    facts: {
      weekAverage,
      previousWeekAverage,
      daysLogged: new Set(points.map((point) => point.date)).size,
      daysWithFour: fullDaysFromPoints(points),
      lows7: points.filter((p) => p.date >= weekStart && p.value < 70).length,
      veryLows7: points.filter((p) => p.date >= weekStart && p.value < 54).length,
      highs7: points.filter((p) => p.date >= weekStart && p.value > 250).length,
      points: points.length,
    },
  };
}

async function getInsights(userId, days = 30) {
  const metrics = await getMetrics(userId, days);
  const insights = buildInsights({
    days,
    count: metrics.summary.count,
    gmi: metrics.summary.gmi,
    coefficientOfVariation: metrics.summary.coefficientOfVariation,
    timeInRangePct: metrics.summary.timeInRange.percent.inRange,
    slotAverages: metrics.slots,
    weekAverage: metrics.facts.weekAverage,
    previousWeekAverage: metrics.facts.previousWeekAverage,
    daysLogged: metrics.facts.daysLogged,
    daysWithFour: metrics.facts.daysWithFour,
    lows7: metrics.facts.lows7,
    veryLows7: metrics.facts.veryLows7,
    highs7: metrics.facts.highs7,
  });
  return { days, range: metrics.range, target: metrics.target, insights };
}

async function getAgp(userId, days = 30) {
  const { start, end } = rangeDays(days);
  const [settings, points] = await Promise.all([
    getUserSettings(userId),
    loadPoints(userId, start, end),
  ]);
  const profile = agpProfile(points);
  return {
    days,
    range: { start, end },
    target: { min: settings.target_min, max: settings.target_max },
    count: points.length,
    daysWithData: new Set(points.map((point) => point.date)).size,
    coveragePct: Math.round((new Set(points.map((p) => p.date)).size / days) * 100),
    profile,
  };
}

async function getHeatmap(userId, days = 90) {
  const { start, end } = rangeDays(days);
  const points = await loadPoints(userId, start, end);
  return { days, range: { start, end }, cells: dailySeries(points) };
}

async function getAchievements(userId) {
  const totals = await pool.query(
    `SELECT
       (SELECT COUNT(*)::int FROM readings WHERE user_id = $1) AS readings,
       (SELECT COUNT(*)::int FROM cgm_entries WHERE user_id = $1) AS cgm,
       (SELECT COUNT(*)::int FROM events WHERE user_id = $1) AS events,
       (SELECT COUNT(*)::int FROM (
          SELECT reading_date FROM readings WHERE user_id = $1
          GROUP BY reading_date HAVING COUNT(DISTINCT slot) = 4
        ) full_days) AS full_days,
       (SELECT array_agg(DISTINCT reading_date::text) FROM readings WHERE user_id = $1) AS dates`,
    [userId]
  );
  const row = totals.rows[0];

  const { start, end } = rangeDays(30);
  const points = await loadPoints(userId, start, end);
  const summary = clinicalSummary(points.map((point) => point.value));
  const streak = dayStreaks(row.dates || [], toISODate(new Date()));

  const list = achievements({
    totalReadings: row.readings,
    cgmCount: row.cgm,
    eventsCount: row.events,
    fullDays: row.full_days,
    streak,
    timeInRangePct: summary.timeInRange.percent.inRange,
  });

  return {
    earned: list.filter((item) => item.earned).length,
    total: list.length,
    streak,
    achievements: list,
    range: { start, end },
  };
}

async function getFollowSnapshot(patientId) {
  const [patient, settings, metrics, todayReadings] = await Promise.all([
    pool.query('SELECT id, name FROM users WHERE id = $1', [patientId]),
    getUserSettings(patientId),
    getMetrics(patientId, 14),
    pool.query(
      `SELECT id, reading_date::text AS date, slot, value FROM readings
       WHERE user_id = $1 AND reading_date = CURRENT_DATE ORDER BY id`,
      [patientId]
    ),
  ]);

  const latestReading = await pool.query(
    `SELECT reading_date::text AS date, slot, value, created_at
     FROM readings WHERE user_id = $1
     ORDER BY reading_date DESC, id DESC LIMIT 1`,
    [patientId]
  );
  const latestCgm = await pool.query(
    `SELECT recorded_at, value FROM cgm_entries WHERE user_id = $1
     ORDER BY recorded_at DESC LIMIT 1`,
    [patientId]
  );

  let latest = null;
  if (latestReading.rows[0]) {
    const reading = latestReading.rows[0];
    const hour = SLOT_HOURS[reading.slot] ?? 12;
    latest = {
      value: reading.value,
      at: `${reading.date}T${String(hour).padStart(2, '0')}:00:00`,
      source: 'reading',
      slotLabel: slotLabel(reading.slot),
    };
  }
  if (latestCgm.rows[0]) {
    const cgmAt = new Date(latestCgm.rows[0].recorded_at);
    if (!latest || cgmAt.toISOString() > new Date(latest.at).toISOString()) {
      latest = {
        value: latestCgm.rows[0].value,
        at: cgmAt.toISOString(),
        source: 'cgm',
        slotLabel: null,
      };
    }
  }

  return {
    patient: { name: patient.rows[0]?.name || 'Sweety user' },
    unit: settings.preferred_unit,
    latest,
    lowAlert: latest ? latest.value < settings.low_alert_threshold : false,
    highAlert: latest ? latest.value > 250 : false,
    target: { min: settings.target_min, max: settings.target_max },
    todayReadings: todayReadings.rows,
    summary: metrics.summary,
    daily: metrics.daily,
    generatedAt: new Date().toISOString(),
  };
}

async function getEpisodes(userId, days = 30) {
  const { start, end } = rangeDays(days);
  const [settings, points] = await Promise.all([
    getUserSettings(userId),
    loadPoints(userId, start, end),
  ]);
  const episodes = detectEpisodes(points, {
    low: settings.target_min,
    high: settings.target_max,
  });
  return {
    days,
    range: { start, end },
    summary: summarizeEpisodes(episodes),
    episodes: episodes.sort((a, b) => b.start.localeCompare(a.start)).slice(0, 50),
  };
}

async function getForecast(userId) {
  const { start, end } = rangeDays(2);
  const [settings, points] = await Promise.all([
    getUserSettings(userId),
    loadPoints(userId, start, end),
  ]);
  const result = forecastSeries(points, { horizonMin: 30 });
  return {
    ...result,
    target: { min: settings.target_min, max: settings.target_max },
    lowThreshold: settings.low_alert_threshold,
    disclaimer: 'A simple trend estimate - not a medical prediction.',
  };
}

async function getIobCob(userId, now = new Date()) {
  const { start } = rangeDays(2);
  const result = await pool.query(
    `SELECT event_type, event_date::text AS date, event_time::text AS time, amount
     FROM events
     WHERE user_id = $1 AND event_date >= $2 AND event_type IN ('insulin', 'carbs')
     ORDER BY event_date, event_time`,
    [userId, start]
  );
  return {
    ...iobCob(
      result.rows.map((row) => ({
        type: row.event_type,
        date: row.date,
        time: row.time ? row.time.slice(0, 5) : null,
        amount: row.amount === null ? null : Number(row.amount),
      })),
      now
    ),
    evaluatedAt: now.toISOString(),
  };
}

module.exports = {
  rangeDays,
  sinceISO,
  loadPoints,
  getMetrics,
  getInsights,
  getAgp,
  getHeatmap,
  getAchievements,
  getFollowSnapshot,
  getEpisodes,
  getForecast,
  getIobCob,
};
