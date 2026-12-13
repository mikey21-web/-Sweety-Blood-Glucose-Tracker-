const express = require('express');
const pool = require('../db');
const authRequired = require('../middleware/auth');
const { slotLabel, slotIndex } = require('../utils/slots');
const {
  validateDate,
  validateSlot,
  validateValue,
  validateNotes,
  validateDateInput,
} = require('../utils/validation');
const { todayISO } = require('../utils/dates');
const { toCsv } = require('../utils/csv');
const { invalidateUser } = require('../cache');

const router = express.Router();
router.use(authRequired);

function article(label) {
  return /^[aeiou]/i.test(label) ? 'an' : 'a';
}

function duplicateMessage(slot) {
  const label = slotLabel(slot);
  return `You already have ${article(label)} ${label} reading for this date.`;
}

function serialize(row) {
  return {
    id: row.id,
    date: row.date,
    slot: row.slot,
    slotLabel: slotLabel(row.slot),
    value: row.value,
    notes: row.notes,
  };
}

function sortBySlot(readings) {
  return readings.sort((a, b) => slotIndex(a.slot) - slotIndex(b.slot));
}

function validateReadingInput(body) {
  const { date, slot, value, notes } = body || {};
  return (
    validateDate(date, todayISO()) ||
    validateSlot(slot) ||
    validateValue(value) ||
    validateNotes(notes)
  );
}

function parseId(raw) {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function buildFilters(req, res) {
  const conditions = ['user_id = $1'];
  const params = [req.userId];

  if (req.query.date !== undefined) {
    const error = validateDateInput(req.query.date);
    if (error) {
      res.status(400).json({ error });
      return null;
    }
    params.push(String(req.query.date).trim());
    conditions.push(`reading_date = $${params.length}`);
  }
  if (req.query.from !== undefined) {
    const error = validateDateInput(req.query.from);
    if (error) {
      res.status(400).json({ error });
      return null;
    }
    params.push(String(req.query.from).trim());
    conditions.push(`reading_date >= $${params.length}`);
  }
  if (req.query.to !== undefined) {
    const error = validateDateInput(req.query.to);
    if (error) {
      res.status(400).json({ error });
      return null;
    }
    params.push(String(req.query.to).trim());
    conditions.push(`reading_date <= $${params.length}`);
  }
  if (req.query.slot !== undefined) {
    const error = validateSlot(req.query.slot);
    if (error) {
      res.status(400).json({ error });
      return null;
    }
    params.push(String(req.query.slot));
    conditions.push(`slot = $${params.length}`);
  }

  return { where: conditions.join(' AND '), params };
}

router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;

    const filters = buildFilters(req, res);
    if (!filters) return;

    const totalResult = await pool.query(
      `SELECT COUNT(*)::int AS total FROM readings WHERE ${filters.where}`,
      filters.params
    );
    const result = await pool.query(
      `SELECT id, reading_date::text AS date, slot, value, notes
       FROM readings
       WHERE ${filters.where}
       ORDER BY reading_date DESC, id ASC
       LIMIT $${filters.params.length + 1} OFFSET $${filters.params.length + 2}`,
      [...filters.params, limit, offset]
    );

    const readings = sortBySlot(result.rows.map(serialize));
    return res.json({ readings, total: totalResult.rows[0].total, page, limit });
  } catch (err) {
    return next(err);
  }
});

router.get('/export.csv', async (req, res, next) => {
  try {
    const filters = buildFilters(req, res);
    if (!filters) return;

    const result = await pool.query(
      `SELECT reading_date::text AS date, slot, value, notes
       FROM readings
       WHERE ${filters.where}
       ORDER BY reading_date ASC, id ASC`,
      filters.params
    );

    const rows = result.rows
      .sort((a, b) => a.date.localeCompare(b.date) || slotIndex(a.slot) - slotIndex(b.slot))
      .map((row) => ({
        date: row.date,
        slot: slotLabel(row.slot),
        value_mgdl: row.value,
        value_mmol: (Math.round((row.value / 18.0182) * 10) / 10).toFixed(1),
        notes: row.notes,
      }));

    const csv = toCsv(rows, ['date', 'slot', 'value_mgdl', 'value_mmol', 'notes']);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sweety-readings.csv"');
    return res.send(csv);
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { date, slot, value, notes } = req.body || {};

    const inputError = validateReadingInput(req.body);
    if (inputError) return res.status(400).json({ error: inputError });

    const duplicate = await pool.query(
      'SELECT id FROM readings WHERE user_id = $1 AND reading_date = $2 AND slot = $3',
      [req.userId, date, slot]
    );
    if (duplicate.rowCount > 0) {
      return res.status(400).json({ error: duplicateMessage(slot) });
    }

    const count = await pool.query(
      'SELECT COUNT(*)::int AS n FROM readings WHERE user_id = $1 AND reading_date = $2',
      [req.userId, date]
    );
    if (count.rows[0].n >= 4) {
      return res.status(400).json({ error: 'You can add only 4 readings per day.' });
    }

    const result = await pool.query(
      `INSERT INTO readings (user_id, reading_date, slot, value, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, reading_date::text AS date, slot, value, notes`,
      [req.userId, date, slot, Number(value), notes?.trim() || null]
    );
    await invalidateUser(req.userId);
    return res.status(201).json({ reading: serialize(result.rows[0]) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: duplicateMessage(req.body?.slot) });
    }
    return next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Reading not found.' });

    const owned = await pool.query('SELECT id FROM readings WHERE id = $1 AND user_id = $2', [
      id,
      req.userId,
    ]);
    if (owned.rowCount === 0) return res.status(404).json({ error: 'Reading not found.' });

    const { date, slot, value, notes } = req.body || {};
    const inputError = validateReadingInput(req.body);
    if (inputError) return res.status(400).json({ error: inputError });

    const duplicate = await pool.query(
      'SELECT id FROM readings WHERE user_id = $1 AND reading_date = $2 AND slot = $3 AND id <> $4',
      [req.userId, date, slot, id]
    );
    if (duplicate.rowCount > 0) {
      return res.status(400).json({ error: duplicateMessage(slot) });
    }

    const count = await pool.query(
      'SELECT COUNT(*)::int AS n FROM readings WHERE user_id = $1 AND reading_date = $2 AND id <> $3',
      [req.userId, date, id]
    );
    if (count.rows[0].n >= 4) {
      return res.status(400).json({ error: 'You can add only 4 readings per day.' });
    }

    const result = await pool.query(
      `UPDATE readings
       SET reading_date = $1, slot = $2, value = $3, notes = $4, updated_at = now()
       WHERE id = $5 AND user_id = $6
       RETURNING id, reading_date::text AS date, slot, value, notes`,
      [date, slot, Number(value), notes?.trim() || null, id, req.userId]
    );
    await invalidateUser(req.userId);
    return res.json({ reading: serialize(result.rows[0]) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: duplicateMessage(req.body?.slot) });
    }
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Reading not found.' });

    const result = await pool.query(
      'DELETE FROM readings WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Reading not found.' });
    await invalidateUser(req.userId);
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
