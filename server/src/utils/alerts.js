const LEVEL_ORDER = { urgent: 0, warning: 1, info: 2 };

// Evaluates simple, explainable alert rules from the latest glucose context.
// Pausing is handled by the caller (the UI stores paused ids locally).
function evaluateAlerts({ latest, latestAt, forecast, settings = {}, now = new Date() }) {
  const alerts = [];
  const low = settings.low_alert_threshold ?? 70;
  const targetMax = settings.target_max ?? 180;

  const push = (id, level, title, message) => alerts.push({ id, level, title, message });

  if (latest !== null && latest !== undefined) {
    if (latest < 54) {
      push(
        'urgent-low',
        'urgent',
        'Urgent low',
        `${latest} mg/dl - treat the low immediately and check with your care team.`
      );
    } else if (latest < low) {
      push('low', 'warning', 'Low glucose', `${latest} mg/dl - below your ${low} mg/dl alert level.`);
    } else if (latest > 250) {
      push(
        'urgent-high',
        'urgent',
        'Very high glucose',
        `${latest} mg/dl - hydrate, check ketones if you use insulin, and follow your care plan.`
      );
    } else if (latest > targetMax) {
      push('high', 'warning', 'High glucose', `${latest} mg/dl - above your ${targetMax} mg/dl target.`);
    }
  }

  const predicted = forecast?.points?.length
    ? forecast.points[forecast.points.length - 1]
    : null;
  if (predicted && predicted.value < low && (latest === null || latest >= low)) {
    push(
      'predicted-low',
      'warning',
      'Low predicted',
      `The recent trend suggests about ${predicted.value} mg/dl in 30 minutes.`
    );
  }

  if (latestAt) {
    const hours = (now.getTime() - new Date(latestAt).getTime()) / 36e5;
    if (hours > 24) {
      push('stale', 'info', 'No recent readings', 'Log a reading so your reports stay useful.');
    }
  } else {
    push('no-data', 'info', 'No readings yet', 'Add your first reading to start tracking.');
  }

  return alerts.sort((a, b) => (LEVEL_ORDER[a.level] ?? 9) - (LEVEL_ORDER[b.level] ?? 9));
}

module.exports = { evaluateAlerts };
