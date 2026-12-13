const express = require('express');
const pool = require('../db');
const authRequired = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

function validate(body) {
  const kind = String(body?.kind ?? '');
  if (!['reading', 'medication'].includes(kind)) return 'Please choose a reminder type.';
  const time = String(body?.timeOfDay ?? '');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return 'Please enter a time like 08:30.';
  if (body?.label !== undefined && String(body.label).length > 100) return 'Label is too long.';
  if (body?.enabled !== undefined && typeof body.enabled !== 'boolean') {
    return 'Enabled must be true or false.';
  }
  return null;
}

router.get('/', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, kind, label, to_char(time_of_day, 'HH24:MI') AS time_of_day, enabled
       FROM reminders WHERE user_id = $1 ORDER BY time_of_day`,
      [req.userId]
    );
    return res.json({ reminders: result.rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const error = validate(req.body);
    if (error) return res.status(400).json({ error });

    const result = await pool.query(
      `INSERT INTO reminders (user_id, kind, label, time_of_day, enabled)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, kind, label, to_char(time_of_day, 'HH24:MI') AS time_of_day, enabled`,
      [
        req.userId,
        req.body.kind,
        req.body.label?.trim() || null,
        req.body.timeOfDay,
        req.body.enabled === undefined ? true : req.body.enabled,
      ]
    );
    return res.status(201).json({ reminder: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const owned = await pool.query('SELECT id FROM reminders WHERE id = $1 AND user_id = $2', [
      id,
      req.userId,
    ]);
    if (owned.rowCount === 0) return res.status(404).json({ error: 'Reminder not found.' });

    const error = validate(req.body);
    if (error) return res.status(400).json({ error });

    const result = await pool.query(
      `UPDATE reminders SET kind = $1, label = $2, time_of_day = $3, enabled = $4
       WHERE id = $5 AND user_id = $6
       RETURNING id, kind, label, to_char(time_of_day, 'HH24:MI') AS time_of_day, enabled`,
      [
        req.body.kind,
        req.body.label?.trim() || null,
        req.body.timeOfDay,
        req.body.enabled === undefined ? true : req.body.enabled,
        id,
        req.userId,
      ]
    );
    return res.json({ reminder: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      'DELETE FROM reminders WHERE id = $1 AND user_id = $2 RETURNING id',
      [Number(req.params.id), req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Reminder not found.' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
