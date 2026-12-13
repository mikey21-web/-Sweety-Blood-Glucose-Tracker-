const express = require('express');
const pool = require('../db');
const authRequired = require('../middleware/auth');
const { loadPoints, rangeDays } = require('../services/analytics');
const { forecast } = require('../utils/stats');
const { evaluateAlerts } = require('../utils/alerts');

const router = express.Router();
router.use(authRequired);

router.get('/', async (req, res, next) => {
  try {
    const user = await pool.query(
      'SELECT alerts_enabled, low_alert_threshold, target_min, target_max FROM users WHERE id = $1',
      [req.userId]
    );
    const settings = user.rows[0];
    if (!settings.alerts_enabled) return res.json({ alerts: [], muted: true });

    const { start, end } = rangeDays(2);
    const points = await loadPoints(req.userId, start, end);
    const last = points[points.length - 1] || null;
    const projected = forecast(points, { horizonMin: 30 });

    const alerts = evaluateAlerts({
      latest: last ? last.value : null,
      latestAt: last ? `${last.date}T${String(last.hour).padStart(2, '0')}:00:00` : null,
      forecast: projected,
      settings,
    });

    return res.json({ alerts, muted: false, latest: last });
  } catch (err) {
    return next(err);
  }
});

router.get('/notifications', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, kind, title, body, read, created_at
       FROM notifications WHERE user_id = $1
       ORDER BY created_at DESC LIMIT 100`,
      [req.userId]
    );
    const unread = result.rows.filter((row) => !row.read).length;
    return res.json({ notifications: result.rows, unread });
  } catch (err) {
    return next(err);
  }
});

router.put('/notifications/:id/read', async (req, res, next) => {
  try {
    const result = await pool.query(
      'UPDATE notifications SET read = true WHERE id = $1 AND user_id = $2 RETURNING id',
      [Number(req.params.id), req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Notification not found.' });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.put('/notifications/read-all', async (req, res, next) => {
  try {
    const result = await pool.query(
      'UPDATE notifications SET read = true WHERE user_id = $1 AND read = false RETURNING id',
      [req.userId]
    );
    return res.json({ marked: result.rowCount });
  } catch (err) {
    return next(err);
  }
});

router.delete('/notifications/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      'DELETE FROM notifications WHERE id = $1 AND user_id = $2 RETURNING id',
      [Number(req.params.id), req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Notification not found.' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
