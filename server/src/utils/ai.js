async function estimateCarbsWithAi(description) {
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
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are a diabetes nutrition assistant. Estimate carbohydrate grams for the meal the user describes. ' +
            'Reply with JSON only, shaped like {"items":[{"food":"","quantity":"","carbs":0}],"totalCarbs":0,"note":""}. ' +
            'The note must remind the user this is an estimate and not medical advice.',
        },
        { role: 'user', content: description },
      ],
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) throw new Error(`AI provider responded with ${response.status}`);
  const data = await response.json();
  const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');

  const items = Array.isArray(parsed.items)
    ? parsed.items.map((item) => ({
        food: String(item.food ?? ''),
        quantity: String(item.quantity ?? ''),
        serving: item.serving ? String(item.serving) : '',
        carbs: Math.max(0, Math.round(Number(item.carbs) || 0)),
      }))
    : [];
  const totalCarbs = Math.max(
    0,
    Math.round(Number(parsed.totalCarbs) || items.reduce((sum, item) => sum + item.carbs, 0))
  );

  return {
    items,
    totalCarbs,
    note: String(parsed.note || 'AI estimate. Check with your care team before dosing.'),
  };
}

module.exports = { estimateCarbsWithAi };
