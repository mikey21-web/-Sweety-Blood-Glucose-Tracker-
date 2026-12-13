const ACHIEVEMENTS = [
  {
    id: 'first_reading',
    title: 'First step',
    detail: 'Log your first reading',
    check: (facts) => facts.totalReadings >= 1,
  },
  {
    id: 'ten_readings',
    title: 'Getting started',
    detail: 'Log 10 readings',
    check: (facts) => facts.totalReadings >= 10,
  },
  {
    id: 'hundred_readings',
    title: 'Century',
    detail: 'Log 100 readings',
    check: (facts) => facts.totalReadings >= 100,
  },
  {
    id: 'full_day',
    title: 'Full picture',
    detail: 'Log all 4 slots in one day',
    check: (facts) => facts.fullDays >= 1,
  },
  {
    id: 'week_streak',
    title: 'Week streak',
    detail: 'Log on 7 days in a row',
    check: (facts) => facts.streak.best >= 7,
  },
  {
    id: 'month_streak',
    title: 'Month streak',
    detail: 'Log on 30 days in a row',
    check: (facts) => facts.streak.best >= 30,
  },
  {
    id: 'cgm_connected',
    title: 'Sensor connected',
    detail: 'Import CGM data',
    check: (facts) => facts.cgmCount > 0,
  },
  {
    id: 'treatment_tracker',
    title: 'Context keeper',
    detail: 'Log 5 treatments or events',
    check: (facts) => facts.eventsCount >= 5,
  },
  {
    id: 'in_range_week',
    title: 'Steady week',
    detail: 'Spend 70%+ of the last 30 days in range',
    check: (facts) => facts.timeInRangePct >= 70,
  },
];

function achievements(facts) {
  return ACHIEVEMENTS.map(({ id, title, detail, check }) => ({
    id,
    title,
    detail,
    earned: Boolean(check(facts)),
  }));
}

module.exports = { achievements, ACHIEVEMENTS };
