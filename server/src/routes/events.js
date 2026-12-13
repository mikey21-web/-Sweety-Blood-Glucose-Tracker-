const express = require('express');
const pool = require('../db');
const authRequired = require('../middleware/auth');
const { validateDate, validateNotes, validateDateInput } = require('../utils/validation');
const { todayISO } = require('../utils/dates');

const router = express.Router();
router.use(authRequired);

const EVENT_TYPES = ['insulin', 'carbs', 'medication', 'exercise', 'weight', 'note'];

function serialize(row) {
  return {
    id: row.id,
    type: row.event_type,
    date: row.date,
    time: row.time ? row.time.slice(0, 5) : null,
    amount: row.amount === null ? null : Number(row.amount),
    unit: row.unit,
    notes: row.notes,
  };
}

function validateEvent(body) {
  if (!EVENT_TYPES.includes(body?.type)) return 'Please choose a valid event type.';
  const dateError = validateDate(body?.date, todayISO());
  if (dateError) return dateError;
  if (
    body?.time !== undefined &&
    body.time !== null &&
    body.time !== '' &&
    !/^\d{2}:\d{2}(:\d{2})?$/.test(String(body.time))
  ) {
    return 'Please enter a valid time (HH:MM).';
  }
  if (body?.amount !== undefined && body.amount !== null && body.amount !== '') {
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount < 0 || amount > 100000) {
      return 'Please enter a valid amount.';
    }
  }
  if (body?.unit !== undefined && body.unit !== null && String(body.unit).length > 20) {
    return 'Unit is too long.';
  }
  return validateNotes(body?.notes);
}

router.get('/', async (req, res, next) => {
  try {
    const conditions = ['user_id = $1'];
    const params = [req.userId];

    for (const [field, column, operator] of [
      ['date', 'event_date', '='],
      ['from', 'event_date', '>='],
      ['to', 'event_date', '<='],
    ]) {
      if (req.query[field] === undefined) continue;
      const error = validateDateInput(req.query[field]);
      if (error) return res.status(400).json({ error });
      params.push(String(req.query[field]));
      conditions.push(`${column} ${operator} $${params.length}`);
    }
    if (req.query.type !== undefined) {
      if (!EVENT_TYPES.includes(req.query.type)) {
        return res.status(400).json({ error: 'Please choose a valid event type.' });
      }
      params.push(req.query.type);
      conditions.push(`event_type = $${params.length}`);
    }

    const result = await pool.query(
      `SELECT id, event_type, event_date::text AS date, event_time::text AS time, amount, unit, notes
       FROM events WHERE ${conditions.join(' AND ')}
       ORDER BY event_date DESC, event_time DESC NULLS LAST, id DESC
       LIMIT 200`,
      params
    );
    return res.json({ events: result.rows.map(serialize) });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const error = validateEvent(req.body);
    if (error) return res.status(400).json({ error });

    const { type, date, time, amount, unit, notes } = req.body;
    const result = await pool.query(
      `INSERT INTO events (user_id, event_type, event_date, event_time, amount, unit, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, event_type, event_date::text AS date, event_time::text AS time, amount, unit, notes`,
      [
        req.userId,
        type,
        date,
        time || null,
        amount === '' || amount === undefined ? null : Number(amount),
        unit || null,
        notes?.trim() || null,
      ]
    );
    return res.status(201).json({ event: serialize(result.rows[0]) });
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(404).json({ error: 'Event not found.' });
    }
    const owned = await pool.query('SELECT id FROM events WHERE id = $1 AND user_id = $2', [
      id,
      req.userId,
    ]);
    if (owned.rowCount === 0) return res.status(404).json({ error: 'Event not found.' });

    const error = validateEvent(req.body);
    if (error) return res.status(400).json({ error });

    const { type, date, time, amount, unit, notes } = req.body;
    const result = await pool.query(
      `UPDATE events
       SET event_type = $1, event_date = $2, event_time = $3, amount = $4, unit = $5, notes = $6
       WHERE id = $7 AND user_id = $8
       RETURNING id, event_type, event_date::text AS date, event_time::text AS time, amount, unit, notes`,
      [
        type,
        date,
        time || null,
        amount === '' || amount === undefined ? null : Number(amount),
        unit || null,
        notes?.trim() || null,
        id,
        req.userId,
      ]
    );
    return res.json({ event: serialize(result.rows[0]) });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await pool.query(
      'DELETE FROM events WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Event not found.' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
module.exports.EVENT_TYPES = EVENT_TYPES;
