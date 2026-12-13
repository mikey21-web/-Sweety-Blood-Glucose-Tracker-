const express = require('express');
const authRequired = require('../middleware/auth');
const { getMetrics } = require('../services/analytics');

const router = express.Router();
router.use(authRequired);

// Kept as the simple public summary endpoint; /api/analytics/* exposes the
// individual clinical views (AGP, insights, heatmap).
router.get('/', async (req, res, next) => {
  try {
    const days = Math.min(180, Math.max(7, parseInt(req.query.days, 10) || 30));
    return res.json(await getMetrics(req.userId, days));
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
