const express = require('express');
const authRequired = require('../middleware/auth');
const { getMetrics, getInsights, getAgp, getHeatmap, getAchievements, getEpisodes, getForecast, getIobCob } = require('../services/analytics');
const { cached, cacheVersion } = require('../cache');
const { todayISO } = require('../utils/dates');

const router = express.Router();
router.use(authRequired);

function parseDays(raw, fallback, max = 180) {
  return Math.min(max, Math.max(7, parseInt(raw, 10) || fallback));
}

function cachedHandler(type, loader) {
  return async (req, res, next) => {
    try {
      const days = parseDays(
        req.query.days,
        type === 'heatmap' ? 90 : 30
      );
      const version = await cacheVersion(req.userId);
      const payload = await cached(
        `sweety:analytics:${type}:${req.userId}:${version}:${days}:${todayISO()}`,
        60,
        () => loader(req.userId, days)
      );
      return res.json(payload);
    } catch (err) {
      return next(err);
    }
  };
}

router.get('/metrics', cachedHandler('metrics', getMetrics));
router.get('/insights', cachedHandler('insights', getInsights));
router.get('/agp', cachedHandler('agp', getAgp));
router.get('/heatmap', cachedHandler('heatmap', getHeatmap));
router.get('/episodes', cachedHandler('episodes', getEpisodes));
router.get('/forecast', cachedHandler('forecast', getForecast));
router.get('/iob', cachedHandler('iob', (userId) => getIobCob(userId)));

router.get('/achievements', async (req, res, next) => {
  try {
    return res.json(await getAchievements(req.userId));
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
