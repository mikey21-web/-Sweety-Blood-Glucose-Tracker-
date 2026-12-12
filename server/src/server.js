require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const path = require('node:path');
const pool = require('./db');
const { initCache } = require('./cache');
const app = require('./app');

async function start() {
  if (process.env.AUTO_MIGRATE === 'true') {
    const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await pool.query(sql);
    console.log('Database schema applied (AUTO_MIGRATE).');
  }

  await initCache();

  const port = Number(process.env.PORT) || 4000;
  app.listen(port, () => {
    console.log(`Sweety API listening on http://localhost:${port}`);
  });
}

start().catch((err) => {
  console.error('Could not start the API:', err);
  process.exit(1);
});
