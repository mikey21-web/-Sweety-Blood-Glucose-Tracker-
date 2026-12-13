function formatGlucose(value) {
  return value === null || value === undefined ? '-' : `${value} mg/dl`;
}

function pickSlot(slots, direction) {
  const withData = slots.filter((slot) => slot.average !== null);
  if (!withData.length) return null;
  return [...withData].sort((a, b) =>
    direction === 'high' ? b.average - a.average : a.average - b.average
  )[0];
}

function topRangeLines(summary) {
  const percent = summary.timeInRange.percent;
  return [
    `In range: ${percent.inRange}%`,
    `Low: ${percent.low}%`,
    `Very low: ${percent.veryLow}%`,
    `High: ${percent.high}%`,
    `Very high: ${percent.veryHigh}%`,
  ].join(' · ');
}

const HELP_TEXT =
  'You can ask me things like "what is my average?", "how much time am I in range?", ' +
  '"did I have any lows this week?", "which slot is worst?", "am I trending better?", ' +
  '"what is my estimated A1c?" or "give me a summary".';

function answerFromRules(question, context) {
  const text = String(question || '').toLowerCase();
  const { metrics, latest } = context;
  const summary = metrics.summary;
  const has = (...words) => words.some((word) => text.includes(word));

  if (!summary.count) {
    return 'There are no readings in the last 30 days yet, so I have nothing to analyse. Log a reading or import CGM data and ask me again.';
  }

  if (has('help', 'what can you')) return HELP_TEXT;

  if (has('average', 'avg', 'mean')) {
    const change = metrics.comparison?.averageChange;
    const delta =
      change === null || change === undefined
        ? ''
        : change < 0
          ? ` That is ${Math.abs(change)} mg/dl lower than the previous 30 days.`
          : change > 0
            ? ` That is ${change} mg/dl higher than the previous 30 days.`
            : ' That is unchanged from the previous 30 days.';
    return `Your 30-day average glucose is ${formatGlucose(summary.average)}.${delta}`;
  }

  if (has('range', 'tir', 'time in')) {
    return `Over the last 30 days: ${topRangeLines(summary)}. The clinical goal is more than 70% in range.`;
  }

  if (has('low', 'hypo')) {
    const lows = metrics.facts.lows7;
    const veryLows = metrics.facts.veryLows7;
    if (!lows && !veryLows) return 'No low readings below 70 mg/dl in the last 7 days. Nice.';
    return `In the last 7 days you had ${lows} low reading${lows === 1 ? '' : 's'} below 70 mg/dl${veryLows ? `, including ${veryLows} very low below 54` : ''}. Treat lows promptly and mention them to your care team.`;
  }

  if (has('high', 'hyper')) {
    const highs = metrics.facts.highs7;
    if (!highs) return 'No very high readings above 250 mg/dl in the last 7 days.';
    return `In the last 7 days you had ${highs} very high reading${highs === 1 ? '' : 's'} above 250 mg/dl. Hydration and your care plan matter here - check with your care team if it keeps happening.`;
  }

  if (has('a1c', 'gmi', 'hba1c')) {
    return `Your estimated A1c (GMI) is ${summary.gmi}% - it is calculated from your average glucose, not a lab test. A lab HbA1c can differ.`;
  }

  if (has('best', 'worst', 'slot', 'time of day')) {
    const best = pickSlot(metrics.slots, 'low');
    const worst = pickSlot(metrics.slots, 'high');
    if (!best || !worst) return 'Not enough per-slot data yet.';
    if (best.slot === worst.slot) {
      return `Only ${best.label} has data so far, averaging ${formatGlucose(best.average)}.`;
    }
    return `${worst.label} runs highest (average ${formatGlucose(worst.average)}), ${best.label} is lowest (${formatGlucose(best.average)}).`;
  }

  if (has('trend', 'better', 'worse', 'improving', 'compare')) {
    const week = metrics.facts.weekAverage;
    const previous = metrics.facts.previousWeekAverage;
    if (week === null || previous === null) return 'I need at least two weeks of data to compare trends.';
    const diff = Math.round((week - previous) * 10) / 10;
    if (Math.abs(diff) < 5) return `Your 7-day average is ${formatGlucose(week)}, about the same as the week before.`;
    return diff < 0
      ? `Your 7-day average is ${formatGlucose(week)}, down ${Math.abs(diff)} mg/dl from the week before - trending better.`
      : `Your 7-day average is ${formatGlucose(week)}, up ${diff} mg/dl from the week before - trending higher.`;
  }

  if (has('streak')) {
    return `You are on a ${metrics.streak.current}-day logging streak (best: ${metrics.streak.best} days).`;
  }

  if (has('count', 'how many', 'readings')) {
    return `You logged ${summary.count} readings in the last 30 days across ${metrics.daily.length} days.`;
  }

  if (has('last', 'latest', 'recent')) {
    if (!latest) return 'No recent reading found.';
    return `Your latest reading was ${formatGlucose(latest.value)}${latest.slotLabel ? ` (${latest.slotLabel})` : ''} on ${latest.date}.`;
  }

  if (has('variable', 'stable', 'variab', 'swing')) {
    return `Your glucose variability (CV) is ${summary.coefficientOfVariation}% - the goal is 36% or less. GRI is ${summary.gri.score} (zone ${summary.gri.zone}, lower is better).`;
  }

  if (has('summary', 'how am i', 'overview', 'doing')) {
    return (
      `30-day snapshot: average ${formatGlucose(summary.average)}, ${summary.timeInRange.percent.inRange}% in range, ` +
      `GMI ${summary.gmi}%, CV ${summary.coefficientOfVariation}%, GRI ${summary.gri.score} (zone ${summary.gri.zone}), ` +
      `${metrics.facts.lows7} low and ${metrics.facts.highs7} very high readings this week.`
    );
  }

  if (has('doctor', 'care team', 'share')) {
    return 'You can connect your doctor in Profile with their doctor code, or create a caregiver follow link. They see reports, you stay in control.';
  }

  return `I did not catch that. ${HELP_TEXT}`;
}

const SUGGESTIONS = [
  'Give me a summary',
  'What is my average?',
  'How much time am I in range?',
  'Did I have any lows this week?',
  'Which slot is worst?',
  'Am I trending better?',
];

module.exports = { answerFromRules, SUGGESTIONS, HELP_TEXT };
