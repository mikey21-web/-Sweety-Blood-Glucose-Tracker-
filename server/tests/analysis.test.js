const {
  mage,
  percentileTable,
  detectEpisodes,
  summarizeEpisodes,
  forecast,
  iobCob,
} = require('../src/utils/stats');
const { parseAppleHealthXml } = require('../src/utils/apple-health');

describe('MAGE', () => {
  test('averages excursions larger than one SD', () => {
    // Alternating 100/200: every excursion is 100 and above the SD.
    expect(mage([100, 200, 100, 200, 100])).toBe(100);
  });

  test('returns null for too little data', () => {
    expect(mage([100, 120])).toBeNull();
    expect(mage([])).toBeNull();
  });
});

describe('percentile table', () => {
  test('returns the requested levels', () => {
    const table = percentileTable([100, 200, 300], [25, 50, 75]);
    expect(table).toEqual([
      { p: 25, value: 150 },
      { p: 50, value: 200 },
      { p: 75, value: 250 },
    ]);
  });

  test('handles empty input', () => {
    expect(percentileTable([], [50])).toEqual([{ p: 50, value: null }]);
  });
});

describe('episode detection', () => {
  const points = [
    { date: '2026-10-01', hour: 8, value: 60 },
    { date: '2026-10-01', hour: 9, value: 55 },
    { date: '2026-10-01', hour: 10, value: 90 },
    { date: '2026-10-01', hour: 14, value: 210 },
    { date: '2026-10-01', hour: 15, value: 190 },
    { date: '2026-10-02', hour: 8, value: 50 },
  ];

  test('groups consecutive out-of-range readings', () => {
    const episodes = detectEpisodes(points);
    expect(episodes).toHaveLength(3);

    const [firstLow, highEpisode, singleLow] = episodes;
    expect(firstLow.kind).toBe('low');
    expect(firstLow.readings).toBe(2);
    expect(firstLow.durationMin).toBe(60);
    expect(firstLow.extreme).toBe(55);

    expect(highEpisode.kind).toBe('high');
    expect(highEpisode.extreme).toBe(210);

    expect(singleLow.readings).toBe(1);
    expect(singleLow.severity).toBe('very-low');
  });

  test('summarises counts, durations and extremes', () => {
    const summary = summarizeEpisodes(detectEpisodes(points));
    expect(summary.total).toBe(3);
    expect(summary.lows).toBe(2);
    expect(summary.veryLows).toBe(1);
    expect(summary.highs).toBe(1);
    expect(summary.worstLow).toBe(50);
    expect(summary.worstHigh).toBe(210);
    expect(summary.lowDurationMin).toBe(60);
  });

  test('respects custom thresholds', () => {
    const episodes = detectEpisodes(
      [
        { date: '2026-10-01', hour: 8, value: 100 },
        { date: '2026-10-01', hour: 9, value: 160 },
      ],
      { low: 80, high: 150 }
    );
    expect(episodes.map((episode) => episode.kind)).toEqual(['high']);
  });
});

describe('forecast', () => {
  test('projects a rising trend', () => {
    const result = forecast([
      { date: '2026-10-01', hour: 10, value: 100 },
      { date: '2026-10-01', hour: 11, value: 120 },
      { date: '2026-10-01', hour: 12, value: 140 },
    ]);
    expect(result.slopePerMin).toBe(0.3);
    expect(result.points[result.points.length - 1]).toEqual({ minutesAhead: 30, value: 150 });
  });

  test('needs at least two points', () => {
    expect(forecast([{ date: '2026-10-01', hour: 10, value: 100 }]).basis).toBe('not-enough-data');
  });

  test('clamps wild slopes', () => {
    const result = forecast([
      { date: '2026-10-01', hour: 10, value: 100 },
      { date: '2026-10-01', hour: 10, value: 500 },
    ]);
    // Two points one minute apart is not possible with slot hours, but the slope
    // must still be clamped to the physiological limit.
    expect(Math.abs(result.slopePerMin)).toBeLessThanOrEqual(2);
  });
});

describe('IOB / COB', () => {
  const now = new Date('2026-10-01T12:00:00');

  test('decays insulin and carbs linearly', () => {
    const result = iobCob(
      [
        { type: 'insulin', date: '2026-10-01', time: '11:00', amount: 10 },
        { type: 'carbs', date: '2026-10-01', time: '11:30', amount: 60 },
      ],
      now,
      { diaMinutes: 240, carbMinutes: 180 }
    );
    expect(result.activeInsulin).toBe(7.5);
    expect(result.activeCarbs).toBe(50);
    expect(result.series).toHaveLength(9);
    expect(result.series[0].insulin).toBe(7.5);
    expect(result.disclaimer).toContain('not for dosing');
  });

  test('ignores future and expired entries', () => {
    const result = iobCob(
      [
        { type: 'insulin', date: '2026-10-01', time: '13:00', amount: 5 },
        { type: 'insulin', date: '2026-10-01', time: '06:00', amount: 5 },
      ],
      now,
      { diaMinutes: 240 }
    );
    expect(result.activeInsulin).toBe(0);
  });
});

describe('Apple Health XML', () => {
  test('extracts glucose records and workouts', () => {
    const xml = `<?xml version="1.0"?><HealthData>
      <Record type="HKQuantityTypeIdentifierBloodGlucose" sourceName="Libre" unit="mg/dL" startDate="2026-01-01 08:00:00 +0530" value="110"/>
      <Record type="HKQuantityTypeIdentifierBloodGlucose" unit="mmol/L" startDate="2026-01-01 09:00:00 +0530" value="6.1"/>
      <Record type="HKQuantityTypeIdentifierStepCount" startDate="2026-01-01 09:00:00 +0530" value="500"/>
      <Workout workoutActivityType="HKWorkoutActivityTypeWalking" duration="30" durationUnit="min" startDate="2026-01-01 17:00:00 +0530" endDate="2026-01-01 17:30:00 +0530"/>
    </HealthData>`;

    const parsed = parseAppleHealthXml(xml);
    expect(parsed.glucose).toHaveLength(2);
    expect(parsed.glucose[0].value).toBe(110);
    expect(parsed.glucose[1].value).toBe(110);
    expect(parsed.workouts).toHaveLength(1);
    expect(parsed.workouts[0]).toMatchObject({ minutes: 30, label: 'Walking', date: '2026-01-01' });
  });

  test('returns empty results for unrelated XML', () => {
    expect(parseAppleHealthXml('<HealthData></HealthData>')).toEqual({ glucose: [], workouts: [] });
  });
});
