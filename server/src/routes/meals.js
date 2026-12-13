const express = require('express');
const authRequired = require('../middleware/auth');
const { estimateCarbsFromText } = require('../utils/foods');
const { estimateCarbsWithAi } = require('../utils/ai');

const router = express.Router();
router.use(authRequired);

router.post('/estimate', async (req, res, next) => {
  try {
    const description = String(req.body?.description ?? '').trim();
    if (!description) return res.status(400).json({ error: 'Please describe your meal.' });
    if (description.length > 500) {
      return res.status(400).json({ error: 'Please keep the description under 500 characters.' });
    }

    if (process.env.OPENAI_API_KEY) {
      try {
        const result = await estimateCarbsWithAi(description);
        return res.json({ source: 'ai', ...result });
      } catch {
        // Provider failed - use the local food table instead.
      }
    }

    return res.json({ source: 'food-table', ...estimateCarbsFromText(description) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
