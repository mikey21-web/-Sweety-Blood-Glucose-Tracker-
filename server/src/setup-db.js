require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const path = require('node:path');
const pool = require('./db');

async function setup() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);
  console.log('Database schema is ready.');
}

setup()
  .catch((err) => {
    console.error('Could not set up the database:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
