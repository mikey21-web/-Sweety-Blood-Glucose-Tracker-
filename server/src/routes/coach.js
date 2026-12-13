const express = require('express');
const pool = require('../db');
const authRequired = require('../middleware/auth');
const { getMetrics } = require('../services/analytics');
const { answerFromRules, SUGGESTIONS } = require('../utils/coach');
const { estimateCarbsWithAi } = require('../utils/ai');

const router = express.Router();
router.use(authRequired);

async function latestReading(userId) {
  const result = await pool.query(
    `SELECT reading_date::text AS date, slot, value FROM readings
     WHERE user_id = $1 ORDER BY reading_date DESC, id DESC LIMIT 1`,
    [userId]
  );
  if (result.rowCount === 0) return null;
  const row = result.rows[0];
  return {
    date: row.date,
    value: row.value,
    slotLabel: { morning: 'Morning (fasting)', after_breakfast: 'After breakfast', after_lunch: 'After lunch', after_dinner: 'After dinner' }[row.slot] || row.slot,
  };
}

router.get('/suggestions', (req, res) => {
  res.json({ suggestions: SUGGESTIONS });
});

router.post('/ask', async (req, res, next) => {
  try {
    const question = String(req.body?.question ?? '').trim();
    if (!question) return res.status(400).json({ error: 'Please ask a question.' });
    if (question.length > 500) {
      return res.status(400).json({ error: 'Please keep the question under 500 characters.' });
    }

    const [metrics, latest] = await Promise.all([getMetrics(req.userId, 30), latestReading(req.userId)]);
    const context = { metrics, latest };

    if (process.env.OPENAI_API_KEY) {
      try {
        const answer = await askAiCoach(question, metrics, latest);
        return res.json({ answer, source: 'ai' });
      } catch {
        // provider failed - use the deterministic rules below
      }
    }

    return res.json({ answer: answerFromRules(question, context), source: 'rules' });
  } catch (err) {
    return next(err);
  }
});

async function askAiCoach(question, metrics, latest) {
  if (typeof estimateCarbsWithAi !== 'function') throw new Error('AI helper unavailable');
  const facts = {
    days: metrics.days,
    average: metrics.summary.average,
    timeInRangePct: metrics.summary.timeInRange.percent,
    gmi: metrics.summary.gmi,
    cv: metrics.summary.coefficientOfVariation,
    gri: metrics.summary.gri,
    slots: metrics.slots,
    streak: metrics.streak,
    weekAverage: metrics.facts.weekAverage,
    previousWeekAverage: metrics.facts.previousWeekAverage,
    lows7: metrics.facts.lows7,
    highs7: metrics.facts.highs7,
    latest,
  };

  const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      messages: [
        {
          role: 'system',
          content:
            'You are Sweety, a friendly diabetes data assistant. Answer ONLY from the facts JSON provided. ' +
            'Never invent numbers, never give dosing or treatment instructions, and remind the user to talk to their care team for medical decisions. Keep it short.',
        },
        { role: 'user', content: `Facts: ${JSON.stringify(facts)}\nQuestion: ${question}` },
      ],
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`AI provider responded with ${response.status}`);
  const data = await response.json();
  const answer = data.choices?.[0]?.message?.content?.trim();
  if (!answer) throw new Error('Empty AI answer');
  return answer;
}

module.exports = router;
