const TONE_ORDER = { danger: 0, warn: 1, good: 2, info: 3 };

// Rule-based pattern detection over the last period's facts. Deterministic and
// explainable on purpose: every insight can be traced back to a number.
function buildInsights(facts) {
  const insights = [];
  const push = (id, tone, title, detail) => insights.push({ id, tone, title, detail });

  if (!facts.count) {
    push(
      'no-data',
      'info',
      'No readings in this period',
      `Log a reading on Today, or import CGM data, to see patterns for the last ${facts.days} days.`
    );
    return insights;
  }

  if (facts.veryLows7 > 0) {
    push(
      'very-low',
      'danger',
      `${facts.veryLows7} very low reading${facts.veryLows7 === 1 ? '' : 's'} this week`,
      'Below 54 mg/dl is a serious low. Treat it right away and talk to your care team about it.'
    );
  } else if (facts.lows7 > 0) {
    push(
      'low',
      'warn',
      `${facts.lows7} low reading${facts.lows7 === 1 ? '' : 's'} this week`,
      'Keep fast-acting carbs nearby and review your lows with your care team.'
    );
  }

  if (facts.highs7 > 0) {
    push(
      'high',
      'warn',
      `${facts.highs7} very high reading${facts.highs7 === 1 ? '' : 's'} this week`,
      'Above 250 mg/dl. Hydrate, check for ketones if you use insulin, and follow your care plan.'
    );
  }

  if (facts.timeInRangePct >= 70) {
    push(
      'tir-good',
      'good',
      `${facts.timeInRangePct}% time in range`,
      'That meets the 70% target. Each extra 5% is clinically meaningful - keep it up.'
    );
  } else if (facts.timeInRangePct < 50) {
    push(
      'tir-low',
      'warn',
      `Only ${facts.timeInRangePct}% time in range`,
      'The clinical goal is above 70%. Small routine changes - meal timing, movement after meals - add up.'
    );
  }

  if (facts.coefficientOfVariation !== null && facts.coefficientOfVariation > 36) {
    push(
      'variability',
      'warn',
      `Glucose is swinging (CV ${facts.coefficientOfVariation}%)`,
      'A coefficient of variation above 36% suggests unstable glucose. Worth reviewing with your care team.'
    );
  }

  if (facts.weekAverage !== null && facts.previousWeekAverage !== null) {
    const change = Math.round((facts.weekAverage - facts.previousWeekAverage) * 10) / 10;
    if (change <= -10) {
      push('trend-down', 'good', 'Trending down', `Your 7-day average dropped ${Math.abs(change)} mg/dl versus the week before.`);
    } else if (change >= 10) {
      push('trend-up', 'warn', 'Trending up', `Your 7-day average rose ${change} mg/dl versus the week before.`);
    }
  }

  const withData = facts.slotAverages.filter((slot) => slot.average !== null);
  if (withData.length >= 2) {
    const sorted = [...withData].sort((a, b) => b.average - a.average);
    const highest = sorted[0];
    const lowest = sorted[sorted.length - 1];
    if (highest.average - lowest.average >= 25) {
      push(
        'slot-pattern',
        'info',
        `${highest.label} runs highest`,
        `${highest.label} averages ${highest.average} mg/dl vs ${lowest.average} mg/dl for ${lowest.label}. That gap is worth discussing.`
      );
    }
  }

  if (facts.daysWithFour >= 5) {
    push(
      'adherence',
      'good',
      'Consistent logging',
      `You logged all 4 slots on ${facts.daysWithFour} days - that makes your reports much more reliable.`
    );
  } else if (facts.daysLogged < Math.max(3, Math.ceil(facts.days / 3))) {
    push(
      'sparse-data',
      'info',
      'More days, better picture',
      `You logged on ${facts.daysLogged} of the last ${facts.days} days. A few more days makes your averages trustworthy.`
    );
  }

  if (facts.gmi !== null) {
    push(
      'gmi',
      'info',
      `Estimated A1c (GMI) ${facts.gmi}%`,
      'Calculated from your average glucose, not a lab test. Use it as a trend, not a diagnosis.'
    );
  }

  return insights.sort(
    (a, b) => (TONE_ORDER[a.tone] ?? 9) - (TONE_ORDER[b.tone] ?? 9)
  );
}

module.exports = { buildInsights };
