const crypto = require('node:crypto');

const counters = new Map();

function record(method, route, status, durationMs) {
  const key = `${method}|${route}|${status}`;
  const entry = counters.get(key) || { count: 0, totalMs: 0 };
  entry.count += 1;
  entry.totalMs += durationMs;
  counters.set(key, entry);
}

function observability(req, res, next) {
  const requestId = req.headers['x-request-id'] || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const route = req.route?.path ? `${req.baseUrl || ''}${req.route.path}` : req.path;
    record(req.method, route, res.statusCode, durationMs);

    if (process.env.NODE_ENV !== 'test' && process.env.LOG_REQUESTS !== 'false') {
      console.log(
        JSON.stringify({
          level: res.statusCode >= 500 ? 'error' : 'info',
          msg: 'http_request',
          requestId,
          method: req.method,
          path: req.originalUrl.split('?')[0],
          route,
          status: res.statusCode,
          durationMs: Math.round(durationMs * 10) / 10,
          userId: req.userId || null,
        })
      );
    }
  });

  next();
}

function metricsText() {
  const lines = [
    '# HELP sweety_http_requests_total Total HTTP requests handled.',
    '# TYPE sweety_http_requests_total counter',
  ];
  const durations = [
    '# HELP sweety_http_request_duration_ms_sum Total request duration in milliseconds.',
    '# TYPE sweety_http_request_duration_ms_sum counter',
  ];

  for (const [key, entry] of [...counters.entries()].sort()) {
    const [method, route, status] = key.split('|');
    const labels = `method="${method}",route="${route}",status="${status}"`;
    lines.push(`sweety_http_requests_total{${labels}} ${entry.count}`);
    durations.push(`sweety_http_request_duration_ms_sum{${labels}} ${Math.round(entry.totalMs * 10) / 10}`);
  }

  return `${[...lines, ...durations].join('\n')}\n`;
}

function metricsRoute(req, res) {
  res.setHeader('Content-Type', 'text/plain; version=0.0.4');
  res.send(metricsText());
}

module.exports = { observability, metricsRoute, metricsText, record };
