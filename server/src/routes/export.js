const express = require('express');
const pool = require('../db');
const authRequired = require('../middleware/auth');
const { buildFhirBundle } = require('../utils/fhir');
const { buildAgpPdf } = require('../utils/pdf-report');
const { getAgp, getMetrics } = require('../services/analytics');

const router = express.Router();
router.use(authRequired);

async function collect(userId) {
  const [user, readings, events, cgm] = await Promise.all([
    pool.query(
      'SELECT id, name, email, role, preferred_unit, target_min, target_max FROM users WHERE id = $1',
      [userId]
    ),
    pool.query(
      `SELECT id, reading_date::text AS date, slot, value, notes, context
       FROM readings WHERE user_id = $1 ORDER BY reading_date, id`,
      [userId]
    ),
    pool.query(
      `SELECT id, event_type, event_date::text AS date, event_time::text AS time, amount, unit, notes
       FROM events WHERE user_id = $1 ORDER BY event_date, id`,
      [userId]
    ),
    pool.query(
      `SELECT id, recorded_at, value, source
       FROM cgm_entries WHERE user_id = $1 ORDER BY recorded_at`,
      [userId]
    ),
  ]);
  return { user: user.rows[0], readings: readings.rows, events: events.rows, cgm: cgm.rows };
}

router.get('/json', async (req, res, next) => {
  try {
    const data = await collect(req.userId);
    res.setHeader('Content-Disposition', 'attachment; filename="sweety-export.json"');
    return res.json({
      exportedAt: new Date().toISOString(),
      format: 'sweety-export-v1',
      user: data.user,
      readings: data.readings,
      events: data.events,
      cgmEntries: data.cgm,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/fhir', async (req, res, next) => {  try {
    const data = await collect(req.userId);
    const bundle = buildFhirBundle({
      user: data.user,
      readings: data.readings,
      cgmEntries: data.cgm,
    });
    res.type('application/fhir+json');
    res.setHeader('Content-Disposition', 'attachment; filename="sweety-fhir.json"');
    return res.send(JSON.stringify(bundle, null, 2));
  } catch (err) {
    return next(err);
  }
});

router.get('/agp.pdf', async (req, res, next) => {
  try {
    const days = Math.min(90, Math.max(7, parseInt(req.query.days, 10) || 30));
    const [user, agp, metrics] = await Promise.all([
      pool.query('SELECT name, email FROM users WHERE id = $1', [req.userId]),
      getAgp(req.userId, days),
      getMetrics(req.userId, days),
    ]);
    const pdf = await buildAgpPdf({ user: user.rows[0], agp, metrics });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="sweety-agp-report.pdf"');
    return res.send(pdf);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
