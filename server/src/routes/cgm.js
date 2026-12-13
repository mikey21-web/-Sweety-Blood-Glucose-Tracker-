const express = require('express');
const pool = require('../db');
const authRequired = require('../middleware/auth');
const { validateDateInput } = require('../utils/validation');
const { parseGlucoseCsv } = require('../utils/cgm-import');
const { fetchNightscoutEntries } = require('../utils/nightscout');
const { parseAppleHealthXml } = require('../utils/apple-health');
const { insertEntries, syncSource } = require('../services/cgm');

const router = express.Router();
router.use(authRequired);

router.get('/', async (req, res, next) => {
  try {
    const conditions = ['user_id = $1'];
    const params = [req.userId];

    for (const [field, operator] of [
      ['from', '>='],
      ['to', '<='],
    ]) {
      if (req.query[field] === undefined) continue;
      const error = validateDateInput(req.query[field]);
      if (error) return res.status(400).json({ error });
      params.push(String(req.query[field]));
      conditions.push(`recorded_at::date ${operator} $${params.length}::date`);
    }

    const limit = Math.min(1000, Math.max(1, parseInt(req.query.limit, 10) || 500));
    const result = await pool.query(
      `SELECT id, recorded_at, value, source
       FROM cgm_entries WHERE ${conditions.join(' AND ')}
       ORDER BY recorded_at DESC LIMIT $${params.length + 1}`,
      [...params, limit]
    );
    const total = await pool.query(
      `SELECT COUNT(*)::int AS total FROM cgm_entries WHERE ${conditions.join(' AND ')}`,
      params
    );

    return res.json({ entries: result.rows, total: total.rows[0].total });
  } catch (err) {
    return next(err);
  }
});

router.post('/import', async (req, res, next) => {
  try {
    const source = String(req.body?.source ?? '').toLowerCase();

    if (source === 'csv') {
      const parsed = parseGlucoseCsv(req.body?.csv);
      if (parsed.error) return res.status(400).json({ error: parsed.error });
      const imported = await insertEntries(req.userId, parsed.entries, 'csv');
      return res.status(201).json({
        source,
        imported,
        skipped: parsed.skipped,
        duplicates: parsed.entries.length - imported,
      });
    }

    if (source === 'nightscout') {
      const count = Math.min(10000, Math.max(1, parseInt(req.body?.count, 10) || 1000));
      const normalized = await fetchNightscoutEntries({
        url: String(req.body?.url || ''),
        token: req.body?.token,
        count,
      });
      if (normalized.entries.length === 0) {
        return res.status(400).json({ error: 'That Nightscout site returned no glucose entries.' });
      }
      const imported = await insertEntries(req.userId, normalized.entries, 'nightscout');
      return res.status(201).json({
        source,
        imported,
        skipped: normalized.skipped,
        duplicates: normalized.entries.length - imported,
      });
    }

    if (source === 'apple-health') {
      const parsed = parseAppleHealthXml(req.body?.xml);
      if (parsed.glucose.length === 0 && parsed.workouts.length === 0) {
        return res.status(400).json({
          error: 'No glucose records or workouts were found in that Apple Health file.',
        });
      }
      const imported = await insertEntries(req.userId, parsed.glucose, 'apple-health');

      let workoutsImported = 0;
      for (const workout of parsed.workouts.slice(0, 500)) {
        const result = await pool.query(
          `INSERT INTO events (user_id, event_type, event_date, event_time, amount, unit, notes)
           VALUES ($1, 'exercise', $2, $3, $4, 'min', $5)`,
          [req.userId, workout.date, workout.time, workout.minutes, `Apple Health: ${workout.label}`]
        );
        workoutsImported += result.rowCount;
      }

      return res.status(201).json({
        source,
        imported,
        workoutsImported,
        skipped: parsed.workouts.length - workoutsImported,
      });
    }

    return res.status(400).json({
      error: 'Please choose an import source (csv, nightscout or apple-health).',
    });
  } catch (err) {
    if (err.message && !err.status) return res.status(400).json({ error: err.message });
    return next(err);
  }
});

// ---- live sync sources ----

router.get('/sources', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, provider, url, interval_minutes, enabled, last_synced_at, last_status
       FROM cgm_sources WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.userId]
    );
    return res.json({ sources: result.rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/sources', async (req, res, next) => {
  try {
    const url = String(req.body?.url ?? '').trim();
    if (!/^https?:\/\//i.test(url)) {
      return res.status(400).json({ error: 'Please provide an http(s) Nightscout URL.' });
    }
    const interval = Math.min(60, Math.max(5, parseInt(req.body?.intervalMinutes, 10) || 5));

    const result = await pool.query(
      `INSERT INTO cgm_sources (user_id, provider, url, token, interval_minutes)
       VALUES ($1, 'nightscout', $2, $3, $4)
       RETURNING id, provider, url, interval_minutes, enabled, last_synced_at, last_status`,
      [req.userId, url, req.body?.token || null, interval]
    );
    return res.status(201).json({ source: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.put('/sources/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const owned = await pool.query('SELECT id FROM cgm_sources WHERE id = $1 AND user_id = $2', [
      id,
      req.userId,
    ]);
    if (owned.rowCount === 0) return res.status(404).json({ error: 'Sync source not found.' });

    if (req.body?.url !== undefined && !/^https?:\/\//i.test(String(req.body.url))) {
      return res.status(400).json({ error: 'Please provide an http(s) Nightscout URL.' });
    }
    const interval =
      req.body?.intervalMinutes === undefined
        ? null
        : Math.min(60, Math.max(5, parseInt(req.body.intervalMinutes, 10) || 5));

    const result = await pool.query(
      `UPDATE cgm_sources
       SET url = COALESCE($2, url),
           token = COALESCE($3, token),
           interval_minutes = COALESCE($4, interval_minutes),
           enabled = COALESCE($5, enabled)
       WHERE id = $1 AND user_id = $6
       RETURNING id, provider, url, interval_minutes, enabled, last_synced_at, last_status`,
      [
        id,
        req.body?.url || null,
        req.body?.token === undefined ? null : req.body.token,
        interval,
        req.body?.enabled === undefined ? null : Boolean(req.body.enabled),
        req.userId,
      ]
    );
    return res.json({ source: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/sources/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      'DELETE FROM cgm_sources WHERE id = $1 AND user_id = $2 RETURNING id',
      [Number(req.params.id), req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Sync source not found.' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

router.post('/sources/:id/sync', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const owned = await pool.query(
      'SELECT id, url, token, last_synced_at FROM cgm_sources WHERE id = $1 AND user_id = $2',
      [id, req.userId]
    );
    if (owned.rowCount === 0) return res.status(404).json({ error: 'Sync source not found.' });

    const result = await syncSource(owned.rows[0], req.userId);
    return res.json(result);
  } catch (err) {
    await pool
      .query('UPDATE cgm_sources SET last_status = $2 WHERE id = $1', [
        Number(req.params.id),
        `error: ${err.message}`,
      ])
      .catch(() => {});
    if (err.message && !err.status) return res.status(400).json({ error: err.message });
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await pool.query(
      'DELETE FROM cgm_entries WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'CGM entry not found.' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

router.delete('/', async (req, res, next) => {
  try {
    const result = await pool.query('DELETE FROM cgm_entries WHERE user_id = $1 RETURNING id', [
      req.userId,
    ]);
    return res.json({ deleted: result.rowCount });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
