const { answerFromRules, HELP_TEXT } = require('../src/utils/coach');

function makeMetrics(overrides = {}) {
  return {
    days: 30,
    summary: {
      count: 10,
      average: 140,
      gmi: 6.7,
      coefficientOfVariation: 30,
      gri: { score: 25, zone: 'B' },
      timeInRange: {
        percent: { inRange: 70, low: 5, veryLow: 1, high: 20, veryHigh: 4 },
      },
    },
    slots: [
      { slot: 'morning', label: 'Morning (fasting)', average: 110, count: 5 },
      { slot: 'after_lunch', label: 'After lunch', average: 180, count: 5 },
    ],
    streak: { current: 3, best: 9 },
    comparison: { averageChange: -8 },
    facts: { weekAverage: 135, previousWeekAverage: 150, lows7: 2, veryLows7: 1, highs7: 1 },
    daily: [{ date: '2026-12-01', average: 140, count: 2 }],
    ...overrides,
  };
}

describe('coach rules', () => {
  test('explains the empty state', () => {
    const metrics = makeMetrics();
    metrics.summary.count = 0;
    expect(answerFromRules('what is my average?', { metrics, latest: null })).toContain('no readings');
  });

  test('answers the average with a comparison', () => {
    const answer = answerFromRules('what is my average?', { metrics: makeMetrics(), latest: null });
    expect(answer).toContain('140 mg/dl');
    expect(answer).toContain('lower than the previous 30 days');
  });

  test('answers time in range', () => {
    const answer = answerFromRules('how much time am i in range?', { metrics: makeMetrics(), latest: null });
    expect(answer).toContain('In range: 70%');
  });

  test('answers low questions', () => {
    const answer = answerFromRules('did i have any lows this week?', { metrics: makeMetrics(), latest: null });
    expect(answer).toContain('2 low readings');
    expect(answer).toContain('1 very low');
  });

  test('answers highs, GMI, slots and trends', () => {
    const metrics = makeMetrics();
    expect(answerFromRules('any highs?', { metrics, latest: null })).toContain('1 very high reading');
    expect(answerFromRules('what is my a1c?', { metrics, latest: null })).toContain('6.7%');
    expect(answerFromRules('which slot is worst?', { metrics, latest: null })).toContain('After lunch runs highest');
    expect(answerFromRules('am i trending better?', { metrics, latest: null })).toContain('down 15 mg/dl');
    expect(answerFromRules('my streak?', { metrics, latest: null })).toContain('3-day');
  });

  test('summarises and reports the latest reading', () => {
    const latest = { date: '2026-12-01', value: 120, slotLabel: 'After lunch' };
    expect(answerFromRules('give me a summary', { metrics: makeMetrics(), latest })).toContain('30-day snapshot');
    expect(answerFromRules('what was my last reading?', { metrics: makeMetrics(), latest })).toContain('120 mg/dl');
  });

  test('offers help and falls back gracefully', () => {
    const metrics = makeMetrics();
    expect(answerFromRules('help', { metrics, latest: null })).toBe(HELP_TEXT);
    expect(answerFromRules('tell me a joke', { metrics, latest: null })).toContain('I did not catch that');
  });
});
