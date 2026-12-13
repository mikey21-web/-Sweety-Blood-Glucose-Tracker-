const pool = require('../db');
const { sendEmail } = require('../utils/email');
const { syncSource } = require('../services/cgm');

function minutesOfDay(date) {
  return date.getHours() * 60 + date.getMinutes();
}

async function notify(userId, kind, title, body) {
  await pool.query(
    'INSERT INTO notifications (user_id, kind, title, body) VALUES ($1, $2, $3, $4)',
    [userId, kind, title, body]
  );
}

// Once-a-day-per-kind guard so a 15-minute schedule cannot spam.
async function alreadyNotifiedToday(userId, kind) {
  const result = await pool.query(
    `SELECT id FROM notifications
     WHERE user_id = $1 AND kind = $2 AND created_at::date = CURRENT_DATE
     LIMIT 1`,
    [userId, kind]
  );
  return result.rowCount > 0;
}

async function runReadingNudge(now = new Date()) {
  const { rows } = await pool.query(
    `SELECT u.id, u.email, u.email_reminders, COUNT(r.id)::int AS readings
     FROM users u
     LEFT JOIN readings r ON r.user_id = u.id AND r.reading_date = CURRENT_DATE
     WHERE u.role = 'patient' AND u.reminder_enabled
     GROUP BY u.id, u.email, u.email_reminders
     HAVING COUNT(r.id) < 4
     ORDER BY u.id`
  );

  let emailed = 0;
  for (const row of rows) {
    if (await alreadyNotifiedToday(row.id, 'reading-reminder')) continue;
    const message = `You have ${row.readings}/4 readings today.`;
    await notify(row.id, 'reading-reminder', 'Reading reminder', message);
    if (row.email_reminders) {
      const delivery = await sendEmail({
        to: row.email,
        subject: 'Sweety: a gentle reading reminder',
        text: `${message} Log the rest in Sweety whenever you are ready.`,
      });
      if (delivery.sent) emailed += 1;
    }
  }
  console.log(`[reminder] ${rows.length} patient(s) below 4 readings, ${emailed} email(s) sent.`);
  return { reminded: rows.length, emailed };
}

async function runReminderScan(now = new Date()) {
  const { rows } = await pool.query(
    `SELECT r.id, r.kind, r.label, r.user_id, u.email, u.email_reminders,
            EXTRACT(HOUR FROM r.time_of_day)::int AS hour,
            EXTRACT(MINUTE FROM r.time_of_day)::int AS minute
     FROM reminders r JOIN users u ON u.id = r.user_id
     WHERE r.enabled`
  );

  const nowMin = minutesOfDay(now);
  let due = 0;
  for (const row of rows) {
    const reminderMin = row.hour * 60 + row.minute;
    const diff = (nowMin - reminderMin + 1440) % 1440;
    if (diff >= 15) continue;
    due += 1;

    const kind = `reminder:${row.id}`;
    if (await alreadyNotifiedToday(row.user_id, kind)) continue;

    const title = row.kind === 'medication' ? 'Medication reminder' : 'Reading reminder';
    const body = row.label || (row.kind === 'medication' ? 'Time for your medication.' : 'Time to log a reading.');
    await notify(row.user_id, kind, title, body);

    if (row.email_reminders) {
      await sendEmail({ to: row.email, subject: `Sweety: ${title}`, text: body });
    }
  }
  console.log(`[reminders] ${due} reminder(s) due.`);
  return { due };
}

async function runLiveSync() {
  const { rows } = await pool.query(
    `SELECT id, user_id, url, token, last_synced_at
     FROM cgm_sources
     WHERE enabled
       AND (last_synced_at IS NULL OR last_synced_at < now() - (interval_minutes || ' minutes')::interval)`
  );

  let imported = 0;
  for (const source of rows) {
    try {
      const result = await syncSource(source, source.user_id);
      imported += result.imported;
    } catch (err) {
      await pool.query('UPDATE cgm_sources SET last_status = $2 WHERE id = $1', [
        source.id,
        `error: ${err.message}`,
      ]);
    }
  }
  console.log(`[sync] ${rows.length} source(s) polled, ${imported} entries imported.`);
  return { sources: rows.length, imported };
}

async function runAlertScan() {
  const { rows } = await pool.query(
    `SELECT u.id, u.email, u.email_reminders, u.low_alert_threshold, latest.value, latest.at
     FROM users u
     JOIN LATERAL (
       SELECT value, at FROM (
         SELECT r.value, r.reading_date::timestamp AS at FROM readings r WHERE r.user_id = u.id
         UNION ALL
         SELECT c.value, c.recorded_at AS at FROM cgm_entries c WHERE c.user_id = u.id
       ) all_values
       ORDER BY at DESC LIMIT 1
     ) latest ON true
     WHERE u.role = 'patient' AND latest.at > now() - interval '24 hours'`
  );

  let alerts = 0;
  for (const row of rows) {
    const value = Number(row.value);
    const urgent = value < 54;
    const low = value < row.low_alert_threshold;
    const high = value > 250;
    if (!urgent && !low && !high) continue;

    const kind = urgent || low ? 'low-alert' : 'high-alert';
    if (await alreadyNotifiedToday(row.id, kind)) continue;

    alerts += 1;
    const title = urgent ? 'Urgent low glucose' : low ? 'Low glucose' : 'Very high glucose';
    const body = `Latest reading: ${value} mg/dl.`;
    await notify(row.id, kind, title, body);

    if (row.email_reminders) {
      await sendEmail({
        to: row.email,
        subject: `Sweety: ${title}`,
        text: `${body} Please follow your care plan and contact your care team if needed.`,
      });
    }
  }
  console.log(`[alerts] ${alerts} alert notification(s) created.`);
  return { alerts };
}

async function runAll(now = new Date()) {
  return {
    readingNudge: await runReadingNudge(now),
    reminders: await runReminderScan(now),
    sync: await runLiveSync(),
    alerts: await runAlertScan(),
  };
}

module.exports = { runReadingNudge, runReminderScan, runLiveSync, runAlertScan, runAll };
