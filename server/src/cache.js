const { createClient } = require('redis');

let client = null;
let ready = false;

async function initCache() {
  if (!process.env.REDIS_URL) return;
  try {
    client = createClient({ url: process.env.REDIS_URL });
    client.on('error', () => {
      ready = false;
    });
    await client.connect();
    ready = true;
    console.log('Redis cache connected.');
  } catch {
    ready = false;
    client = null;
    console.warn('Redis is unavailable - continuing without caching.');
  }
}

function isCacheReady() {
  return ready;
}

async function cacheVersion(userId) {
  if (!ready) return '0';
  try {
    return (await client.get(`sweety:v:${userId}`)) || '0';
  } catch {
    return '0';
  }
}

async function invalidateUser(userId) {
  if (!ready) return;
  try {
    await client.incr(`sweety:v:${userId}`);
  } catch {
    // Caching is best-effort; a miss just means the next read recomputes.
  }
}

async function cached(key, ttlSeconds, loader) {
  if (!ready) return loader();
  try {
    const hit = await client.get(key);
    if (hit !== null) return JSON.parse(hit);
  } catch {
    // fall through to the loader
  }
  const value = await loader();
  try {
    await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
  } catch {
    // ignore cache write failures
  }
  return value;
}

async function closeCache() {
  if (client && ready) {
    try {
      await client.quit();
    } catch {
      // ignore
    }
  }
  ready = false;
  client = null;
}

module.exports = { initCache, isCacheReady, cacheVersion, invalidateUser, cached, closeCache };
