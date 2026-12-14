const { estimateA1c, summarizeValues, dailySeries, slotAverages } = require('../src/utils/stats');
const { mgdlToMmol, mmolToMgdl } = require('../src/utils/units');
const { csvCell, toCsv } = require('../src/utils/csv');

describe('estimated A1c', () => {
  test('uses the ADA eAG formula', () => {
    expect(estimateA1c(154)).toBeCloseTo(7.0, 1);
    expect(estimateA1c(120)).toBe(5.8);
    expect(estimateA1c(180)).toBe(7.9);
    expect(estimateA1c(null)).toBeNull();
  });
});

describe('summarizeValues', () => {
  test('computes average, extremes and time in range', () => {
    const result = summarizeValues([100, 200, 60, 180, 70], { targetMin: 70, targetMax: 180 });
    expect(result.count).toBe(5);
    expect(result.average).toBe(122);
    expect(result.highest).toBe(200);
    expect(result.lowest).toBe(60);
    expect(result.timeInRange).toEqual({
      inRange: 3,
      below: 1,
      above: 1,
      inRangePct: 60,
      belowPct: 20,
      abovePct: 20,
    });
  });

  test('returns an empty summary when there are no values', () => {
    const result = summarizeValues([]);
    expect(result.count).toBe(0);
    expect(result.average).toBeNull();
    expect(result.highest).toBeNull();
    expect(result.estimatedA1c).toBeNull();
    expect(result.timeInRange.inRangePct).toBe(0);
  });

  test('respects a custom target range', () => {
    const result = summarizeValues([90, 150], { targetMin: 80, targetMax: 160 });
    expect(result.timeInRange.inRangePct).toBe(100);
  });
});

describe('dailySeries', () => {
  test('groups by date, averages and sorts chronologically', () => {
    const series = dailySeries([
      { date: '2026-10-02', value: 120, slot: 'morning' },
      { date: '2026-10-01', value: 100, slot: 'morning' },
      { date: '2026-10-01', value: 140, slot: 'after_lunch' },
    ]);
    expect(series).toEqual([
      { date: '2026-10-01', average: 120, count: 2 },
      { date: '2026-10-02', average: 120, count: 1 },
    ]);
  });
});

describe('slotAverages', () => {
  test('averages per slot in the requested order', () => {
    const rows = [
      { slot: 'morning', value: 100 },
      { slot: 'morning', value: 140 },
      { slot: 'after_lunch', value: 150 },
    ];
    expect(slotAverages(rows, ['after_lunch', 'morning', 'after_dinner'])).toEqual([
      { slot: 'after_lunch', count: 1, average: 150 },
      { slot: 'morning', count: 2, average: 120 },
      { slot: 'after_dinner', count: 0, average: null },
    ]);
  });
});

describe('unit conversion', () => {
  test('converts between mg/dl and mmol/l', () => {
    expect(mgdlToMmol(180)).toBe(10);
    expect(mgdlToMmol(100)).toBe(5.5);
    expect(mmolToMgdl(5.5)).toBe(99);
    expect(mmolToMgdl(10)).toBe(180);
  });
});

describe('CSV output', () => {
  test('escapes commas, quotes and newlines', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(csvCell(null)).toBe('');
  });

  test('builds a header plus rows', () => {
    const csv = toCsv([{ date: '2026-10-15', value: 120 }], ['date', 'value']);
    expect(csv).toBe('date,value\n2026-10-15,120\n');
  });
});
