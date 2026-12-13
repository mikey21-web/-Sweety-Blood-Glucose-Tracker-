require('dotenv').config({ quiet: true });
const { Queue, Worker } = require('bullmq');
const pool = require('../db');
const { runAll, runReadingNudge, runReminderScan, runLiveSync, runAlertScan } = require('./tasks');

const QUEUE_NAME = 'reminders';

function redisConnection() {
  const url = new URL(process.env.REDIS_URL);
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    password: url.password || undefined,
  };
}

async function handleJob(job) {
  switch (job.name) {
    case 'daily-reminder':
      return runReadingNudge();
    case 'fifteen-min':
      return {
        reminders: await runReminderScan(),
        sync: await runLiveSync(),
        alerts: await runAlertScan(),
      };
    default:
      return {};
  }
}

async function main() {
  if (!process.env.REDIS_URL) {
    console.error('REDIS_URL is required to run the reminder worker.');
    process.exitCode = 1;
    return;
  }

  if (process.argv.includes('--run-now')) {
    console.log(JSON.stringify(await runAll(), null, 2));
    await pool.end();
    return;
  }

  const connection = redisConnection();
  const queue = new Queue(QUEUE_NAME, { connection });

  if (typeof queue.upsertJobScheduler === 'function') {
    await queue.upsertJobScheduler('daily-reminder', { pattern: '0 20 * * *' }, { name: 'daily-reminder' });
    await queue.upsertJobScheduler('fifteen-min', { pattern: '*/15 * * * *' }, { name: 'fifteen-min' });
  } else {
    await queue.add('daily-reminder', {}, { repeat: { pattern: '0 20 * * *' } });
    await queue.add('fifteen-min', {}, { repeat: { pattern: '*/15 * * * *' } });
  }

  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      const result = await handleJob(job);
      return result;
    },
    { connection }
  );

  worker.on('completed', (job) => console.log(`Job ${job.id} (${job.name}) completed.`));
  worker.on('failed', (job, err) => console.error(`Job ${job?.id} failed:`, err.message));

  console.log('Worker running. Scheduled: daily reminder at 20:00, 15-minute scans (reminders, CGM sync, alerts).');

  const shutdown = async () => {
    await worker.close();
    await queue.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Worker crashed:', err);
  process.exitCode = 1;
});
