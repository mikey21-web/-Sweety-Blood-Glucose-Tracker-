const {
  gmi,
  gri,
  griZone,
  glucoseBuckets,
  clinicalSummary,
  agpProfile,
  rollingAverage,
  dayStreaks,
  percentile,
} = require('../src/utils/stats');
const { achievements } = require('../src/utils/achievements');
const { buildInsights } = require('../src/utils/insights');

describe('GMI', () => {
  test('matches the Bergenstal formula', () => {
    expect(gmi(154)).toBe(7.0);
    expect(gmi(120)).toBe(6.2);
    expect(gmi(180)).toBe(7.6);
    expect(gmi(null)).toBeNull();
  });
});

describe('GRI', () => {
  test('matches the published example', () => {
    const result = gri({ veryLow: 5, low: 10, high: 20, veryHigh: 15 });
    expect(result.score).toBe(79);
    expect(result.hypoComponent).toBe(13);
    expect(result.hyperComponent).toBe(25);
    expect(result.zone).toBe('D');
  });

  test('caps at 100 and assigns zones', () => {
    expect(gri({ veryLow: 20, low: 20, high: 20, veryHigh: 20 }).score).toBe(100);
    expect(griZone(0)).toBe('A');
    expect(griZone(20)).toBe('A');
    expect(griZone(21)).toBe('B');
    expect(griZone(41)).toBe('C');
    expect(griZone(61)).toBe('D');
    expect(griZone(81)).toBe('E');
  });
});

describe('glucose buckets', () => {
  test('classifies the five clinical ranges at their boundaries', () => {
    const result = glucoseBuckets([53, 54, 69, 70, 180, 181, 250, 251]);
    expect(result.counts).toEqual({ veryLow: 1, low: 2, inRange: 2, high: 2, veryHigh: 1 });
    expect(result.percent.inRange).toBe(25);
  });
});

describe('clinical summary', () => {
  test('combines average, variability, GMI and GRI', () => {
    const summary = clinicalSummary([100, 200, 60, 180, 70], { targetMin: 70, targetMax: 180 });
    expect(summary.count).toBe(5);
    expect(summary.average).toBe(122);
    expect(summary.median).toBe(100);
    expect(summary.highest).toBe(200);
    expect(summary.lowest).toBe(60);
    expect(summary.standardDeviation).toBe(64.2);
    expect(summary.coefficientOfVariation).toBe(52.6);
    expect(summary.gmi).toBe(6.2);
    expect(summary.gri.score).toBeGreaterThan(0);
    expect(summary.timeInRange.percent.inRange).toBe(60);
  });

  test('returns nulls when there is no data', () => {
    const summary = clinicalSummary([]);
    expect(summary.count).toBe(0);
    expect(summary.average).toBeNull();
    expect(summary.gmi).toBeNull();
    expect(summary.gri.score).toBe(0);
  });
});

describe('percentile helper', () => {
  test('interpolates between values', () => {
    expect(percentile([1, 2, 3, 4], 50)).toBe(2.5);
    expect(percentile([1, 2, 3, 4], 25)).toBe(1.75);
    expect(percentile([1, 2, 3, 4], 0)).toBe(1);
    expect(percentile([1, 2, 3, 4], 100)).toBe(4);
    expect(percentile([], 50)).toBeNull();
  });
});

describe('AGP profile', () => {
  test('folds days into 24 hourly percentile bands', () => {
    const profile = agpProfile([
      { hour: 0, value: 120 },
      { hour: 0, value: 100 },
      { hour: 0, value: 110 },
      { hour: 12, value: 200 },
    ]);
    expect(profile).toHaveLength(24);
    expect(profile[0]).toMatchObject({ hour: 0, count: 3, p50: 110 });
    expect(profile[12]).toMatchObject({ hour: 12, count: 1, p50: 200 });
    expect(profile[5].p50).toBeNull();
  });
});

describe('rolling average', () => {
  test('smooths a series over the window', () => {
    const result = rollingAverage(
      [
        { date: '2026-10-01', average: 100 },
        { date: '2026-10-02', average: 200 },
        { date: '2026-10-03', average: 300 },
      ],
      2
    );
    expect(result.map((point) => point.rolling)).toEqual([100, 150, 250]);
  });
});

describe('streaks', () => {
  test('counts the current and best streak', () => {
    const dates = ['2026-10-10', '2026-10-11', '2026-10-12', '2026-10-14'];
    expect(dayStreaks(dates, '2026-10-14')).toEqual({ current: 1, best: 3 });
  });

  test('allows the current streak to end yesterday', () => {
    const dates = ['2026-10-11', '2026-10-12', '2026-10-13'];
    expect(dayStreaks(dates, '2026-10-14')).toEqual({ current: 3, best: 3 });
  });
});

describe('achievements', () => {
  test('earns badges from activity facts', () => {
    const list = achievements({
      totalReadings: 12,
      cgmCount: 0,
      eventsCount: 5,
      fullDays: 1,
      streak: { best: 7, current: 2 },
      timeInRangePct: 75,
    });
    const earned = list.filter((item) => item.earned).map((item) => item.id);
    expect(earned).toEqual(
      expect.arrayContaining([
        'first_reading',
        'ten_readings',
        'full_day',
        'week_streak',
        'treatment_tracker',
        'in_range_week',
      ])
    );
    expect(earned).not.toContain('hundred_readings');
    expect(earned).not.toContain('cgm_connected');
  });
});

describe('insights', () => {
  test('prioritises the most serious findings first', () => {
    const insights = buildInsights({
      days: 30,
      count: 10,
      gmi: 6.2,
      coefficientOfVariation: 40,
      timeInRangePct: 45,
      slotAverages: [
        { label: 'After lunch', average: 180 },
        { label: 'Morning', average: 110 },
      ],
      weekAverage: 170,
      previousWeekAverage: 150,
      daysLogged: 5,
      daysWithFour: 1,
      lows7: 2,
      veryLows7: 1,
      highs7: 0,
    });
    expect(insights[0].id).toBe('very-low');
    expect(insights[0].tone).toBe('danger');
    const ids = insights.map((insight) => insight.id);
    expect(ids).toEqual(
      expect.arrayContaining(['tir-low', 'variability', 'trend-up', 'slot-pattern', 'sparse-data', 'gmi'])
    );
  });

  test('returns a single helpful message when there is no data', () => {
    expect(buildInsights({ days: 30, count: 0 })).toEqual([
      expect.objectContaining({ id: 'no-data', tone: 'info' }),
    ]);
  });
});
