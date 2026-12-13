const express = require('express');
const crypto = require('node:crypto');
const pool = require('../db');
const authRequired = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

router.get('/', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id, label, token, created_at FROM follower_links WHERE patient_id = $1 ORDER BY created_at DESC',
      [req.userId]
    );
    return res.json({ links: result.rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const label = String(req.body?.label ?? '').trim().slice(0, 60) || 'Caregiver';
    const token = crypto.randomBytes(18).toString('base64url');
    const result = await pool.query(
      'INSERT INTO follower_links (patient_id, label, token) VALUES ($1, $2, $3) RETURNING id, label, token, created_at',
      [req.userId, label, token]
    );
    return res.status(201).json({ link: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await pool.query(
      'DELETE FROM follower_links WHERE id = $1 AND patient_id = $2 RETURNING id',
      [id, req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Follower link not found.' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
