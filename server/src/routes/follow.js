const express = require('express');
const pool = require('../db');
const { getFollowSnapshot } = require('../services/analytics');

const router = express.Router();

// Public, read-only caregiver view. The token is the only credential, so this
// route is deliberately narrow: one patient snapshot, nothing writable.
router.get('/:token', async (req, res, next) => {
  try {
    const { token } = req.params;
    if (!/^[A-Za-z0-9_-]{10,}$/.test(token)) {
      return res.status(404).json({ error: 'This follow link is not valid.' });
    }

    const link = await pool.query(
      'SELECT id, patient_id, label FROM follower_links WHERE token = $1',
      [token]
    );
    if (link.rowCount === 0) {
      return res.status(404).json({ error: 'This follow link is not valid.' });
    }

    const snapshot = await getFollowSnapshot(link.rows[0].patient_id);
    return res.json({ ...snapshot, linkLabel: link.rows[0].label });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
