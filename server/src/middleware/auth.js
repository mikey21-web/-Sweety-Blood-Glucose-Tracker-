const jwt = require('jsonwebtoken');
const pool = require('../db');

async function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Please log in to continue.' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Your session expired. Please log in again.' });
  }

  req.userId = Number(payload.sub);
  req.sessionId = payload.sid || null;

  if (req.sessionId) {
    try {
      const session = await pool.query(
        'SELECT id FROM sessions WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL',
        [req.sessionId, req.userId]
      );
      if (session.rowCount === 0) {
        return res.status(401).json({ error: 'Your session expired. Please log in again.' });
      }
    } catch {
      return res.status(401).json({ error: 'Your session expired. Please log in again.' });
    }
  }

  return next();
}

module.exports = authRequired;
