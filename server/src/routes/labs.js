const express = require('express');
const pool = require('../db');
const authRequired = require('../middleware/auth');
const { validateDateInput, validateNotes } = require('../utils/validation');
const { clinicalSummary } = require('../utils/stats');
const { todayISO } = require('../utils/dates');

const router = express.Router();
router.use(authRequired);

const TEST_TYPES = ['hba1c', 'ketone', 'systolic', 'diastolic', 'ldl', 'creatinine', 'weight'];

function serialize(row) {
  return {
    id: row.id,
    date: row.date,
    testType: row.test_type,
    value: Number(row.value),
    unit: row.unit,
    notes: row.notes,
  };
}

function validate(body) {
  const testType = String(body?.testType ?? '').trim().toLowerCase();
  if (!TEST_TYPES.includes(testType)) {
    return `Test type must be one of: ${TEST_TYPES.join(', ')}.`;
  }
  const dateError = validateDateInput(body?.date);
  if (dateError) return dateError;
  if (String(body.date) > todayISO()) return 'Date cannot be in the future.';
  const value = Number(body?.value);
  if (!Number.isFinite(value) || value < 0 || value > 10000) return 'Please enter a valid value.';
  if (body?.unit !== undefined && body.unit !== null && String(body.unit).length > 20) {
    return 'Unit is too long.';
  }
  return validateNotes(body?.notes);
}

router.get('/', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, result_date::text AS date, test_type, value, unit, notes
       FROM lab_results WHERE user_id = $1
       ORDER BY result_date DESC, id DESC LIMIT 200`,
      [req.userId]
    );
    const results = result.rows.map(serialize);

    const latestByType = {};
    for (const item of results) {
      if (!latestByType[item.testType]) latestByType[item.testType] = item;
    }

    let gmiComparison = null;
    if (latestByType.hba1c) {
      const readings = await pool.query(
        `SELECT value FROM readings
         WHERE user_id = $1 AND reading_date >= CURRENT_DATE - 90`,
        [req.userId]
      );
      const summary = clinicalSummary(readings.rows.map((row) => row.value));
      if (summary.count >= 7 && summary.gmi !== null) {
        gmiComparison = {
          labA1c: latestByType.hba1c.value,
          labDate: latestByType.hba1c.date,
          gmi: summary.gmi,
          difference: Math.round((latestByType.hba1c.value - summary.gmi) * 100) / 100,
        };
      }
    }

    return res.json({ results, latestByType, gmiComparison, testTypes: TEST_TYPES });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const error = validate(req.body);
    if (error) return res.status(400).json({ error });

    const { date, value } = req.body;
    const testType = String(req.body.testType).trim().toLowerCase();
    const result = await pool.query(
      `INSERT INTO lab_results (user_id, result_date, test_type, value, unit, notes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, result_date::text AS date, test_type, value, unit, notes`,
      [req.userId, date, testType, Number(value), req.body.unit || null, req.body.notes?.trim() || null]
    );
    return res.status(201).json({ result: serialize(result.rows[0]) });
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const owned = await pool.query('SELECT id FROM lab_results WHERE id = $1 AND user_id = $2', [
      id,
      req.userId,
    ]);
    if (owned.rowCount === 0) return res.status(404).json({ error: 'Lab result not found.' });

    const error = validate(req.body);
    if (error) return res.status(400).json({ error });

    const { date, value } = req.body;
    const testType = String(req.body.testType).trim().toLowerCase();
    const result = await pool.query(
      `UPDATE lab_results SET result_date = $1, test_type = $2, value = $3, unit = $4, notes = $5
       WHERE id = $6 AND user_id = $7
       RETURNING id, result_date::text AS date, test_type, value, unit, notes`,
      [date, testType, Number(value), req.body.unit || null, req.body.notes?.trim() || null, id, req.userId]
    );
    return res.json({ result: serialize(result.rows[0]) });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      'DELETE FROM lab_results WHERE id = $1 AND user_id = $2 RETURNING id',
      [Number(req.params.id), req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Lab result not found.' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
module.exports.TEST_TYPES = TEST_TYPES;
