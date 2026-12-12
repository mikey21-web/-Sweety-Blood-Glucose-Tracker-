const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const pool = require('../db');
const authRequired = require('../middleware/auth');
const { verifyTotp } = require('../utils/totp');

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = ['patient', 'doctor'];

const USER_COLUMNS =
  'id, name, email, role, preferred_unit, target_min, target_max, doctor_code, reminder_enabled, low_alert_threshold, two_factor_enabled, alerts_enabled, email_reminders';

function signToken(user, sessionId) {
  return jwt.sign({ sub: String(user.id), email: user.email, sid: sessionId }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });
}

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

async function createSession(userId, req) {
  const sessionId = crypto.randomUUID();
  await pool.query('INSERT INTO sessions (id, user_id, user_agent) VALUES ($1, $2, $3)', [
    sessionId,
    userId,
    (req.headers['user-agent'] || '').slice(0, 300),
  ]);
  return sessionId;
}

function generateDoctorCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (const byte of bytes) code += alphabet[byte % alphabet.length];
  return `DOC-${code}`;
}

router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const role = req.body?.role === undefined ? 'patient' : String(req.body.role);

    if (!name) return res.status(400).json({ error: 'Please enter your name.' });
    if (name.length > 100) return res.status(400).json({ error: 'Name is too long.' });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    if (!ROLES.includes(role)) return res.status(400).json({ error: 'Please choose a valid account type.' });

    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rowCount > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const doctorCode = role === 'doctor' ? generateDoctorCode() : null;
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, role, doctor_code)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${USER_COLUMNS}`,
      [name, email, passwordHash, role, doctorCode]
    );

    const user = result.rows[0];
    const sessionId = await createSession(user.id, req);
    return res.status(201).json({ token: signToken(user, sessionId), user: publicUser(user) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const code = req.body?.code === undefined ? null : String(req.body.code).trim();

    if (!email || !password) {
      return res.status(400).json({ error: 'Please enter your email and password.' });
    }

    const result = await pool.query(
      `SELECT ${USER_COLUMNS}, password_hash, two_factor_secret FROM users WHERE email = $1`,
      [email]
    );
    const user = result.rows[0];
    const passwordOk = user ? await bcrypt.compare(password, user.password_hash) : false;

    if (!user || !passwordOk) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.two_factor_enabled) {
      if (!code) {
        return res
          .status(401)
          .json({ error: 'Two-factor code required.', twoFactorRequired: true });
      }
      if (!verifyTotp(user.two_factor_secret, code)) {
        return res
          .status(401)
          .json({ error: 'That two-factor code is not valid.', twoFactorRequired: true });
      }
    }

    const sessionId = await createSession(user.id, req);
    return res.json({ token: signToken(user, sessionId), user: publicUser(user) });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', authRequired, async (req, res, next) => {
  try {
    if (req.sessionId) {
      await pool.query('UPDATE sessions SET revoked_at = now() WHERE id = $1 AND user_id = $2', [
        req.sessionId,
        req.userId,
      ]);
    }
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

router.get('/me', authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [req.userId]);
    if (result.rowCount === 0) return res.status(401).json({ error: 'Please log in to continue.' });
    return res.json({ user: publicUser(result.rows[0]) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
module.exports.publicUser = publicUser;
