const express = require('express');
const authRequired = require('../middleware/auth');
const { validateDateInput } = require('../utils/validation');
const { buildReport, isRangeType } = require('../services/reports');
const { cached, cacheVersion } = require('../cache');

const router = express.Router();
router.use(authRequired);

router.get('/:type', async (req, res, next) => {
  try {
    const { type } = req.params;
    if (!isRangeType(type)) return res.status(404).json({ error: 'Unknown report type.' });

    const raw = req.query.date;
    const error = validateDateInput(raw);
    if (error) return res.status(400).json({ error });
    const date = String(raw).trim();

    const version = await cacheVersion(req.userId);
    const report = await cached(`sweety:report:${req.userId}:${version}:${type}:${date}`, 60, () =>
      buildReport(req.userId, type, date)
    );
    return res.json(report);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
