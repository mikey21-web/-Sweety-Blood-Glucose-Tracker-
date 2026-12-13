const { roundOne } = require('./dates');

// ADA/eAG formula: eAG (mg/dl) = 28.7 x A1c - 46.7
function estimateA1c(averageMgdl) {
  if (averageMgdl === null || averageMgdl === undefined) return null;
  return roundOne((averageMgdl + 46.7) / 28.7);
}

// GMI = 3.31 + 0.02392 x mean glucose (mg/dl) - Bergenstal et al., Diabetes Care 2018.
function gmi(averageMgdl) {
  if (averageMgdl === null || averageMgdl === undefined) return null;
  return roundOne(3.31 + 0.02392 * averageMgdl);
}

function mean(values) {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function stdev(values, average = mean(values)) {
  if (values.length < 2) return 0;
  const variance =
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function percentile(sortedValues, p) {
  if (!sortedValues.length) return null;
  if (sortedValues.length === 1) return sortedValues[0];
  const rank = (p / 100) * (sortedValues.length - 1);
  const lower = Math.floor(rank);
  const upper = Math.ceil(rank);
  if (lower === upper) return sortedValues[lower];
  return sortedValues[lower] + (sortedValues[upper] - sortedValues[lower]) * (rank - lower);
}

function glucoseBuckets(values) {
  const count = values.length;
  const tally = { veryLow: 0, low: 0, inRange: 0, high: 0, veryHigh: 0 };
  for (const value of values) {
    if (value < 54) tally.veryLow += 1;
    else if (value < 70) tally.low += 1;
    else if (value <= 180) tally.inRange += 1;
    else if (value <= 250) tally.high += 1;
    else tally.veryHigh += 1;
  }
  const pct = (n) => (count ? Math.round((n / count) * 1000) / 10 : 0);
  return {
    counts: tally,
    percent: {
      veryLow: pct(tally.veryLow),
      low: pct(tally.low),
      inRange: pct(tally.inRange),
      high: pct(tally.high),
      veryHigh: pct(tally.veryHigh),
    },
  };
}

function griZone(score) {
  if (score <= 20) return 'A';
  if (score <= 40) return 'B';
  if (score <= 60) return 'C';
  if (score <= 80) return 'D';
  return 'E';
}

// GRI = 3.0 x VLow + 2.4 x Low + 1.6 x VHigh + 0.8 x High (Klonoff et al., 2022), capped at 100.
function gri(percent) {
  const hypoComponent = percent.veryLow + 0.8 * percent.low;
  const hyperComponent = percent.veryHigh + 0.5 * percent.high;
  const raw = 3.0 * hypoComponent + 1.6 * hyperComponent;
  const score = Math.min(100, Math.round(raw * 10) / 10);
  return {
    score,
    zone: griZone(score),
    hypoComponent: roundOne(hypoComponent),
    hyperComponent: roundOne(hyperComponent),
  };
}

function clinicalSummary(values, { targetMin = 70, targetMax = 180 } = {}) {
  const buckets = glucoseBuckets(values);

  if (values.length === 0) {
    return {
      count: 0,
      average: null,
      median: null,
      highest: null,
      lowest: null,
      standardDeviation: null,
      coefficientOfVariation: null,
      estimatedA1c: null,
      gmi: null,
      mage: null,
      percentiles: percentileTable([]),
      gri: { score: 0, zone: 'A', hypoComponent: 0, hyperComponent: 0 },
      timeInRange: { target: { min: targetMin, max: targetMax }, ...buckets },
    };
  }

  const average = roundOne(mean(values));
  const sd = stdev(values, average);
  const sorted = [...values].sort((a, b) => a - b);

  return {
    count: values.length,
    average,
    median: roundOne(percentile(sorted, 50)),
    highest: sorted[sorted.length - 1],
    lowest: sorted[0],
    standardDeviation: roundOne(sd),
    coefficientOfVariation: average ? roundOne((sd / average) * 100) : null,
    estimatedA1c: estimateA1c(average),
    gmi: gmi(average),
    mage: mage(values),
    percentiles: percentileTable(values),
    gri: gri(buckets.percent),
    timeInRange: { target: { min: targetMin, max: targetMax }, ...buckets },
  };
}

function summarizeValues(values, target) {
  const summary = clinicalSummary(values, target);
  return {
    count: summary.count,
    average: summary.average,
    highest: summary.highest,
    lowest: summary.lowest,
    estimatedA1c: summary.estimatedA1c,
    timeInRange: {
      inRange: summary.timeInRange.counts.inRange,
      below: summary.timeInRange.counts.veryLow + summary.timeInRange.counts.low,
      above: summary.timeInRange.counts.high + summary.timeInRange.counts.veryHigh,
      inRangePct: summary.timeInRange.percent.inRange,
      belowPct:
        Math.round(
          (summary.timeInRange.percent.veryLow + summary.timeInRange.percent.low) * 10
        ) / 10,
      abovePct:
        Math.round(
          (summary.timeInRange.percent.high + summary.timeInRange.percent.veryHigh) * 10
        ) / 10,
    },
  };
}

function dailySeries(rows) {
  const byDate = new Map();
  for (const row of rows) {
    const entry = byDate.get(row.date) || { date: row.date, total: 0, count: 0 };
    entry.total += row.value;
    entry.count += 1;
    byDate.set(row.date, entry);
  }
  return [...byDate.values()]
    .map((entry) => ({
      date: entry.date,
      average: roundOne(entry.total / entry.count),
      count: entry.count,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function slotAverages(rows, slots) {
  return slots.map((slot) => {
    const values = rows.filter((row) => row.slot === slot).map((row) => row.value);
    return {
      slot,
      count: values.length,
      average: values.length ? roundOne(values.reduce((a, b) => a + b, 0) / values.length) : null,
    };
  });
}

// AGP: fold all days into one 24-hour day and compute percentile bands per hour.
function agpProfile(points) {
  const byHour = Array.from({ length: 24 }, () => []);
  for (const point of points) {
    byHour[point.hour].push(point.value);
  }
  return byHour.map((values, hour) => {
    values.sort((a, b) => a - b);
    return {
      hour,
      count: values.length,
      p5: values.length ? roundOne(percentile(values, 5)) : null,
      p25: values.length ? roundOne(percentile(values, 25)) : null,
      p50: values.length ? roundOne(percentile(values, 50)) : null,
      p75: values.length ? roundOne(percentile(values, 75)) : null,
      p95: values.length ? roundOne(percentile(values, 95)) : null,
    };
  });
}

function rollingAverage(series, window = 7) {
  return series.map((point, index) => {
    const slice = series.slice(Math.max(0, index - window + 1), index + 1);
    return {
      ...point,
      rolling: roundOne(slice.reduce((sum, item) => sum + item.average, 0) / slice.length),
    };
  });
}

function dayStreaks(isoDates, todayISO) {  const dateSet = new Set(isoDates);
  const shift = (iso, delta) => {
    const [year, month, day] = iso.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    date.setDate(date.getDate() + delta);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate()
    ).padStart(2, '0')}`;
  };

  let current = 0;
  let cursor = dateSet.has(todayISO) ? todayISO : shift(todayISO, -1);
  while (dateSet.has(cursor)) {
    current += 1;
    cursor = shift(cursor, -1);
  }

  let best = 0;
  let run = 0;
  let previous = null;
  for (const iso of [...dateSet].sort()) {
    run = previous && shift(previous, 1) === iso ? run + 1 : 1;
    best = Math.max(best, run);
    previous = iso;
  }

  return { current, best };
}

// ---- extended analytics: MAGE, percentile table, episodes, forecast ----

function mage(values) {
  if (values.length < 3) return null;
  const sd = stdev(values);
  const turning = [values[0]];
  let direction = 0;
  let candidate = values[0];
  for (let i = 1; i < values.length; i += 1) {
    const delta = values[i] - candidate;
    if (delta === 0) continue;
    const sign = Math.sign(delta);
    if (direction === 0 || sign === direction) {
      candidate = values[i];
      direction = sign;
    } else {
      turning.push(candidate);
      candidate = values[i];
      direction = sign;
    }
  }
  turning.push(candidate);

  const excursions = [];
  for (let i = 1; i < turning.length; i += 1) {
    const amplitude = Math.abs(turning[i] - turning[i - 1]);
    if (amplitude > sd) excursions.push(amplitude);
  }
  if (excursions.length === 0) return 0;
  return roundOne(excursions.reduce((a, b) => a + b, 0) / excursions.length);
}

function percentileTable(values, levels = [5, 10, 25, 50, 75, 90, 95]) {
  if (!values.length) return levels.map((p) => ({ p, value: null }));
  const sorted = [...values].sort((a, b) => a - b);
  return levels.map((p) => ({ p, value: roundOne(percentile(sorted, p)) }));
}

function pointMinutes(point) {
  const [year, month, day] = point.date.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / 60000 + (point.hour ?? 12) * 60;
}

function isoFromMinutes(minutes) {
  return new Date(minutes * 60000).toISOString();
}

// Groups consecutive out-of-range readings into episodes. Works for sparse
// fingerstick data (an episode may be a single reading) and dense CGM data.
function detectEpisodes(points, { low = 70, high = 180, maxGap = 120 } = {}) {
  const sorted = points
    .map((point) => ({ ...point, minutes: pointMinutes(point) }))
    .sort((a, b) => a.minutes - b.minutes);

  const episodes = [];
  let current = null;
  let previous = null;

  const flush = () => {
    if (current) episodes.push(current);
    current = null;
  };

  for (const point of sorted) {
    if (previous && point.minutes - previous.minutes > maxGap) flush();
    const kind = point.value < low ? 'low' : point.value > high ? 'high' : null;

    if (!kind) {
      flush();
      previous = point;
      continue;
    }

    if (current && current.kind === kind) {
      current.endMin = point.minutes;
      current.readings += 1;
      current.extreme =
        kind === 'low' ? Math.min(current.extreme, point.value) : Math.max(current.extreme, point.value);
    } else {
      flush();
      current = {
        kind,
        startMin: point.minutes,
        endMin: point.minutes,
        readings: 1,
        extreme: point.value,
      };
    }
    previous = point;
  }
  flush();

  return episodes.map((episode) => ({
    kind: episode.kind,
    severity:
      episode.kind === 'low'
        ? episode.extreme < 54
          ? 'very-low'
          : 'low'
        : episode.extreme > 250
          ? 'very-high'
          : 'high',
    start: isoFromMinutes(episode.startMin),
    end: isoFromMinutes(episode.endMin),
    durationMin: episode.endMin - episode.startMin,
    readings: episode.readings,
    extreme: episode.extreme,
  }));
}

function summarizeEpisodes(episodes) {
  const lows = episodes.filter((e) => e.kind === 'low');
  const highs = episodes.filter((e) => e.kind === 'high');
  return {
    total: episodes.length,
    lows: lows.length,
    veryLows: lows.filter((e) => e.severity === 'very-low').length,
    highs: highs.length,
    veryHighs: highs.filter((e) => e.severity === 'very-high').length,
    lowDurationMin: lows.reduce((sum, e) => sum + e.durationMin, 0),
    highDurationMin: highs.reduce((sum, e) => sum + e.durationMin, 0),
    worstLow: lows.length ? Math.min(...lows.map((e) => e.extreme)) : null,
    worstHigh: highs.length ? Math.max(...highs.map((e) => e.extreme)) : null,
  };
}

// Simple trend projection - a straight line through recent points, clamped to a
// physiological slope. This is an informational estimate, not a medical prediction.
function forecast(points, { horizonMin = 30, windowMin = 180 } = {}) {
  const sorted = points
    .map((point) => ({ ...point, minutes: pointMinutes(point) }))
    .sort((a, b) => a.minutes - b.minutes);

  if (sorted.length < 2) {
    return { points: [], slopePerMin: null, basis: 'not-enough-data', lastValue: null };
  }

  const last = sorted[sorted.length - 1];
  const recent = sorted.filter((point) => last.minutes - point.minutes <= windowMin);

  if (recent.length < 2) {
    return { points: [], slopePerMin: null, basis: 'not-enough-data', lastValue: last.value };
  }

  const meanX = recent.reduce((sum, point) => sum + point.minutes, 0) / recent.length;
  const meanY = recent.reduce((sum, point) => sum + point.value, 0) / recent.length;
  let numerator = 0;
  let denominator = 0;
  for (const point of recent) {
    numerator += (point.minutes - meanX) * (point.value - meanY);
    denominator += (point.minutes - meanX) ** 2;
  }
  const rawSlope = denominator ? numerator / denominator : 0;
  const slope = Math.max(-2, Math.min(2, rawSlope));

  const projected = [];
  for (let minutes = 5; minutes <= horizonMin; minutes += 5) {
    const value = Math.round(last.value + slope * minutes);
    projected.push({ minutesAhead: minutes, value: Math.max(20, Math.min(600, value)) });
  }

  return {
    points: projected,
    slopePerMin: roundOne(slope),
    basis: 'linear-trend',
    lastValue: last.value,
    windowReadings: recent.length,
  };
}

// ---- insulin on board / carbs on board ----
// Linear decay curves; informational only, not a dosing calculator.
function iobCob(events, now = new Date(), { diaMinutes = 240, carbMinutes = 180 } = {}) {
  const nowMs = now.getTime();
  let activeInsulin = 0;
  let activeCarbs = 0;

  for (const event of events) {
    const when = new Date(`${event.date}T${event.time || '12:00'}:00`).getTime();
    const elapsedMin = (nowMs - when) / 60000;
    if (elapsedMin < 0) continue;

    if (event.type === 'insulin' && event.amount) {
      if (elapsedMin < diaMinutes) {
        activeInsulin += Number(event.amount) * (1 - elapsedMin / diaMinutes);
      }
    }
    if (event.type === 'carbs' && event.amount) {
      if (elapsedMin < carbMinutes) {
        activeCarbs += Number(event.amount) * (1 - elapsedMin / carbMinutes);
      }
    }
  }

  const series = [];
  for (let minutes = 0; minutes <= diaMinutes; minutes += 30) {
    let insulin = 0;
    let carbs = 0;
    const future = nowMs + minutes * 60000;
    for (const event of events) {
      const when = new Date(`${event.date}T${event.time || '12:00'}:00`).getTime();
      const elapsedMin = (future - when) / 60000;
      if (elapsedMin < 0) continue;
      if (event.type === 'insulin' && event.amount && elapsedMin < diaMinutes) {
        insulin += Number(event.amount) * (1 - elapsedMin / diaMinutes);
      }
      if (event.type === 'carbs' && event.amount && elapsedMin < carbMinutes) {
        carbs += Number(event.amount) * (1 - elapsedMin / carbMinutes);
      }
    }
    series.push({
      minutesAhead: minutes,
      insulin: Math.round(insulin * 100) / 100,
      carbs: Math.round(carbs * 10) / 10,
    });
  }

  return {
    activeInsulin: Math.round(activeInsulin * 100) / 100,
    activeCarbs: Math.round(activeCarbs * 10) / 10,
    diaMinutes,
    carbMinutes,
    series,
    disclaimer: 'Estimated from logged entries with simple decay curves - not for dosing decisions.',
  };
}

module.exports = {
  estimateA1c,
  gmi,
  mean,
  stdev,
  percentile,
  glucoseBuckets,
  gri,
  griZone,
  clinicalSummary,
  summarizeValues,
  dailySeries,
  slotAverages,
  agpProfile,
  rollingAverage,
  dayStreaks,
  mage,
  percentileTable,
  detectEpisodes,
  summarizeEpisodes,
  forecast,
  iobCob,
};
