const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const authRequired = require('../middleware/auth');
const QRCode = require('qrcode');
const { generateSecret, verifyTotp, otpauthUrl } = require('../utils/totp');

const router = express.Router();
router.use(authRequired);

const USER_COLUMNS =
  'id, name, email, role, preferred_unit, target_min, target_max, doctor_code, reminder_enabled, low_alert_threshold, two_factor_enabled, alerts_enabled, email_reminders';

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    preferredUnit: user.preferred_unit,
    targetMin: user.target_min,
    targetMax: user.target_max,
    doctorCode: user.doctor_code,
    reminderEnabled: user.reminder_enabled,
    lowAlertThreshold: user.low_alert_threshold,
    twoFactorEnabled: user.two_factor_enabled,
    alertsEnabled: user.alerts_enabled,
    emailReminders: user.email_reminders,
  };
}

router.get('/', async (req, res, next) => {
  try {
    const result = await pool.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [req.userId]);
    if (result.rowCount === 0) return res.status(401).json({ error: 'Please log in to continue.' });

    const doctors = await pool.query(
      `SELECT u.id, u.name, u.email
       FROM doctor_patients dp
       JOIN users u ON u.id = dp.doctor_id
       WHERE dp.patient_id = $1
       ORDER BY u.name`,
      [req.userId]
    );

    return res.json({ user: publicUser(result.rows[0]), linkedDoctors: doctors.rows });
  } catch (err) {
    return next(err);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const {
      name,
      preferredUnit,
      targetMin,
      targetMax,
      reminderEnabled,
      lowAlertThreshold,
      alertsEnabled,
      emailReminders,
    } = req.body || {};

    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (!trimmed) return res.status(400).json({ error: 'Please enter your name.' });
      if (trimmed.length > 100) return res.status(400).json({ error: 'Name is too long.' });
    }
    if (preferredUnit !== undefined && !['mgdl', 'mmol'].includes(preferredUnit)) {
      return res.status(400).json({ error: 'Please choose a valid unit.' });
    }
    const min = targetMin === undefined ? undefined : Number(targetMin);
    const max = targetMax === undefined ? undefined : Number(targetMax);
    if (min !== undefined && (!Number.isInteger(min) || min < 40 || min > 599)) {
      return res.status(400).json({ error: 'Target minimum must be a whole number between 40 and 599.' });
    }
    if (max !== undefined && (!Number.isInteger(max) || max < 41 || max > 600)) {
      return res.status(400).json({ error: 'Target maximum must be a whole number between 41 and 600.' });
    }
    if (min !== undefined && max !== undefined && min >= max) {
      return res.status(400).json({ error: 'Target minimum must be lower than the maximum.' });
    }
    const low = lowAlertThreshold === undefined ? undefined : Number(lowAlertThreshold);
    if (low !== undefined && (!Number.isInteger(low) || low < 40 || low > 300)) {
      return res.status(400).json({ error: 'Low alert must be a whole number between 40 and 300.' });
    }
    if (reminderEnabled !== undefined && typeof reminderEnabled !== 'boolean') {
      return res.status(400).json({ error: 'Reminder setting must be true or false.' });
    }
    if (alertsEnabled !== undefined && typeof alertsEnabled !== 'boolean') {
      return res.status(400).json({ error: 'Alerts setting must be true or false.' });
    }
    if (emailReminders !== undefined && typeof emailReminders !== 'boolean') {
      return res.status(400).json({ error: 'Email reminders setting must be true or false.' });
    }

    const result = await pool.query(
      `UPDATE users
       SET name = COALESCE($2, name),
           preferred_unit = COALESCE($3, preferred_unit),
           target_min = COALESCE($4, target_min),
           target_max = COALESCE($5, target_max),
           reminder_enabled = COALESCE($6, reminder_enabled),
           low_alert_threshold = COALESCE($7, low_alert_threshold),
           alerts_enabled = COALESCE($8, alerts_enabled),
           email_reminders = COALESCE($9, email_reminders)
       WHERE id = $1
       RETURNING ${USER_COLUMNS}`,
      [
        req.userId,
        name === undefined ? null : String(name).trim(),
        preferredUnit === undefined ? null : preferredUnit,
        min === undefined ? null : min,
        max === undefined ? null : max,
        reminderEnabled === undefined ? null : reminderEnabled,
        low === undefined ? null : low,
        alertsEnabled === undefined ? null : alertsEnabled,
        emailReminders === undefined ? null : emailReminders,
      ]
    );

    const updated = result.rows[0];
    if (updated.target_min >= updated.target_max) {
      return res.status(400).json({ error: 'Target minimum must be lower than the maximum.' });
    }
    return res.json({ user: publicUser(updated) });
  } catch (err) {
    return next(err);
  }
});

router.put('/password', async (req, res, next) => {
  try {
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Please enter your current and new password.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    }

    const result = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.userId]);
    const ok = await bcrypt.compare(currentPassword, result.rows[0].password_hash);
    if (!ok) return res.status(400).json({ error: 'Your current password is incorrect.' });

    const hash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password_hash = $2 WHERE id = $1', [req.userId, hash]);
    return res.json({ message: 'Password updated.' });
  } catch (err) {
    return next(err);
  }
});

router.get('/audit', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT a.id, a.action, a.created_at, u.name AS actor_name, u.role AS actor_role
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_id
       WHERE a.subject_id = $1
       ORDER BY a.created_at DESC
       LIMIT 50`,
      [req.userId]
    );
    return res.json({ entries: result.rows });
  } catch (err) {
    return next(err);
  }
});

router.delete('/', async (req, res, next) => {
  try {
    const password = String(req.body?.password ?? '');
    if (!password) return res.status(400).json({ error: 'Please enter your password to confirm.' });

    const result = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.userId]);
    const ok = await bcrypt.compare(password, result.rows[0].password_hash);
    if (!ok) return res.status(400).json({ error: 'That password is incorrect.' });

    await pool.query('DELETE FROM users WHERE id = $1', [req.userId]);
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

router.get('/sessions', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, user_agent, created_at, last_used_at
       FROM sessions
       WHERE user_id = $1 AND revoked_at IS NULL
       ORDER BY created_at DESC`,
      [req.userId]
    );
    return res.json({
      sessions: result.rows.map((row) => ({ ...row, current: row.id === req.sessionId })),
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/sessions/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      'UPDATE sessions SET revoked_at = now() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL RETURNING id',
      [req.params.id, req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Session not found.' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

router.delete('/sessions', async (req, res, next) => {
  try {
    const result = await pool.query(
      `UPDATE sessions SET revoked_at = now()
       WHERE user_id = $1 AND revoked_at IS NULL AND id <> $2
       RETURNING id`,
      [req.userId, req.sessionId || '00000000-0000-0000-0000-000000000000']
    );
    return res.json({ revoked: result.rowCount });
  } catch (err) {
    return next(err);
  }
});

router.post('/2fa/setup', async (req, res, next) => {
  try {
    const secret = generateSecret();
    const user = await pool.query('SELECT email, two_factor_enabled FROM users WHERE id = $1', [req.userId]);
    if (user.rows[0].two_factor_enabled) {
      return res.status(400).json({ error: 'Two-factor authentication is already enabled.' });
    }
    // Stored pending until the user verifies a code.
    await pool.query('UPDATE users SET two_factor_secret = $2 WHERE id = $1', [req.userId, secret]);
    const url = otpauthUrl({ secret, account: user.rows[0].email });
    const qrDataUrl = await QRCode.toDataURL(url, { margin: 1, width: 220 });
    return res.json({ secret, otpauthUrl: url, qrDataUrl });
  } catch (err) {
    return next(err);
  }
});

router.post('/2fa/enable', async (req, res, next) => {
  try {
    const code = String(req.body?.code ?? '').trim();
    const result = await pool.query('SELECT two_factor_secret FROM users WHERE id = $1', [req.userId]);
    const secret = result.rows[0].two_factor_secret;
    if (!secret) return res.status(400).json({ error: 'Start the setup first.' });
    if (!verifyTotp(secret, code)) {
      return res.status(400).json({ error: 'That code is not valid. Check your authenticator app.' });
    }
    await pool.query('UPDATE users SET two_factor_enabled = true WHERE id = $1', [req.userId]);
    return res.json({ message: 'Two-factor authentication enabled.' });
  } catch (err) {
    return next(err);
  }
});

router.post('/2fa/disable', async (req, res, next) => {
  try {
    const password = String(req.body?.password ?? '');
    const result = await pool.query(
      'SELECT password_hash, two_factor_enabled FROM users WHERE id = $1',
      [req.userId]
    );
    if (!result.rows[0].two_factor_enabled) {
      return res.status(400).json({ error: 'Two-factor authentication is not enabled.' });
    }
    const ok = await bcrypt.compare(password, result.rows[0].password_hash);
    if (!ok) return res.status(400).json({ error: 'That password is incorrect.' });

    await pool.query(
      'UPDATE users SET two_factor_enabled = false, two_factor_secret = NULL WHERE id = $1',
      [req.userId]
    );
    return res.json({ message: 'Two-factor authentication disabled.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
