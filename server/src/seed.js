require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const pool = require('./db');
const { SLOT_KEYS } = require('./utils/slots');
const { toISODate } = require('./utils/dates');

const DEMO_PATIENT_EMAIL = 'demo@sweety.app';
const DEMO_PATIENT_PASSWORD = 'Demo1234!';
const DEMO_DOCTOR_EMAIL = 'doc@sweety.app';
const DEMO_DOCTOR_PASSWORD = 'Demo1234!';
const DEMO_DOCTOR_CODE = 'DOC-DEMO1';

const BASE_BY_SLOT = {
  morning: 100,
  after_breakfast: 150,
  after_lunch: 140,
  after_dinner: 160,
};

const NOTES = [
  'Felt a little dizzy before this one.',
  'Taken 2 hours after the meal.',
  'Walked 30 minutes before measuring.',
  'Skipped my usual snack today.',
  'Slightly stressed at work.',
];

function daysAgoISO(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return toISODate(date);
}

async function seed() {
  await pool.query('DELETE FROM users WHERE email IN ($1, $2)', [
    DEMO_PATIENT_EMAIL,
    DEMO_DOCTOR_EMAIL,
  ]);

  const patientHash = await bcrypt.hash(DEMO_PATIENT_PASSWORD, 10);
  const patient = await pool.query(
    `INSERT INTO users (name, email, password_hash, target_min, target_max)
     VALUES ($1, $2, $3, 70, 180)
     RETURNING id`,
    ['Demo Patient', DEMO_PATIENT_EMAIL, patientHash]
  );
  const patientId = patient.rows[0].id;

  const doctorHash = await bcrypt.hash(DEMO_DOCTOR_PASSWORD, 10);
  const doctor = await pool.query(
    `INSERT INTO users (name, email, password_hash, role, doctor_code)
     VALUES ($1, $2, $3, 'doctor', $4)
     RETURNING id`,
    ['Dr. Demo', DEMO_DOCTOR_EMAIL, doctorHash, DEMO_DOCTOR_CODE]
  );

  await pool.query(
    'INSERT INTO doctor_patients (doctor_id, patient_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [doctor.rows[0].id, patientId]
  );

  let inserted = 0;
  for (let days = 45; days >= 0; days -= 1) {
    if (days % 7 === 3) continue;
    const date = daysAgoISO(days);
    const slots = SLOT_KEYS.filter((slot, index) => (days + index) % 3 !== 0);

    for (const slot of slots) {
      const wobble = ((days * 7 + slot.length * 13) % 40) - 15;
      const value = Math.min(600, Math.max(40, BASE_BY_SLOT[slot] + wobble));
      const notes = days % 6 === 0 ? NOTES[(days + slot.length) % NOTES.length] : null;
      const result = await pool.query(
        `INSERT INTO readings (user_id, reading_date, slot, value, notes)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id, reading_date, slot) DO NOTHING`,
        [patientId, date, slot, value, notes]
      );
      inserted += result.rowCount;
    }
  }

  // Two days of CGM-style sensor data so the AGP, charts and imports have a
  // realistic continuous glucose curve to show off.
  const now = new Date();
  let cgmCount = 0;
  for (let days = 1; days >= 0; days -= 1) {
    const day = new Date(now);
    day.setDate(day.getDate() - days);
    for (let hour = 0; hour < 24; hour += 1) {
      for (const minute of [0, 30]) {
        if (days === 0 && hour > now.getHours()) continue;
        const when = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);
        const wave = 45 * Math.sin(((hour * 60 + minute) / 1440) * Math.PI * 2 + 1.2);
        const value = Math.max(45, Math.min(320, Math.round(115 + wave + ((hour * 7 + minute) % 13))));
        const result = await pool.query(
          `INSERT INTO cgm_entries (user_id, recorded_at, value, source)
           VALUES ($1, $2, $3, 'seed')
           ON CONFLICT (user_id, recorded_at, source) DO NOTHING`,
          [patientId, when, value]
        );
        cgmCount += result.rowCount;
      }
    }
  }

  const events = [
    { days: 0, type: 'insulin', time: '08:00', amount: 10, unit: 'units', notes: 'Morning dose' },
    { days: 0, type: 'carbs', time: '08:30', amount: 42, unit: 'g', notes: 'Breakfast' },
    { days: 1, type: 'insulin', time: '20:00', amount: 6, unit: 'units', notes: 'Evening dose' },
    { days: 1, type: 'exercise', time: '18:30', amount: 30, unit: 'min', notes: 'Walk' },
    { days: 2, type: 'carbs', time: '13:00', amount: 55, unit: 'g', notes: 'Lunch' },
    { days: 3, type: 'medication', time: '09:00', amount: 500, unit: 'mg', notes: 'Metformin' },
    { days: 4, type: 'weight', time: '07:30', amount: 72.5, unit: 'kg', notes: null },
  ];

  // A recent bolus so "On board" shows active insulin instead of an empty card.
  const minutesAgo = (minutes) => {
    const when = new Date(Date.now() - minutes * 60000);
    return `${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`;
  };
  events.push(
    { days: 0, type: 'insulin', time: minutesAgo(50), amount: 4, unit: 'units', notes: 'Lunch bolus' },
    { days: 0, type: 'carbs', time: minutesAgo(45), amount: 45, unit: 'g', notes: 'Lunch' }
  );

  for (const event of events) {
    await pool.query(
      `INSERT INTO events (user_id, event_type, event_date, event_time, amount, unit, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [patientId, event.type, daysAgoISO(event.days), event.time, event.amount, event.unit, event.notes]
    );
  }

  const labs = [
    { days: 5, type: 'HbA1c', value: 6.4, unit: '%', notes: 'Quarterly check' },
    { days: 5, type: 'LDL', value: 96, unit: 'mg/dl', notes: null },
    { days: 5, type: 'Creatinine', value: 0.9, unit: 'mg/dl', notes: null },
    { days: 12, type: 'Blood pressure', value: 118, unit: 'mmHg', notes: 'Systolic' },
    { days: 2, type: 'Ketones', value: 0.2, unit: 'mmol/L', notes: null },
    { days: 1, type: 'Weight', value: 72.4, unit: 'kg', notes: null },
  ];
  for (const lab of labs) {
    await pool.query(
      `INSERT INTO lab_results (user_id, result_date, test_type, value, unit, notes)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [patientId, daysAgoISO(lab.days), lab.type, lab.value, lab.unit, lab.notes]
    );
  }

  await pool.query(
    `INSERT INTO reminders (user_id, kind, label, time_of_day) VALUES
     ($1, 'reading', 'Morning reading', '08:00'),
     ($1, 'reading', 'After dinner reading', '20:30'),
     ($1, 'medication', 'Metformin', '09:00')`,
    [patientId]
  );

  await pool.query(
    `INSERT INTO notifications (user_id, kind, title, body) VALUES
     ($1, 'reminder', 'Morning reading due', 'Log your fasting glucose.'),
     ($1, 'reminder', 'After dinner reading due', 'Log your after dinner glucose.'),
     ($1, 'alert', 'Low reading flagged', 'A recent reading was below your low alert threshold.')`,
    [patientId]
  );

  await pool.query(
    `INSERT INTO follower_links (patient_id, label, token)
     VALUES ($1, 'Family', 'demo-family-link-token')`,
    [patientId]
  );

  console.log(`Seeded demo data with ${inserted} readings, ${cgmCount} CGM entries and ${events.length} events.`);
  console.log('  Patient login:');
  console.log(`    Email:    ${DEMO_PATIENT_EMAIL}`);
  console.log(`    Password: ${DEMO_PATIENT_PASSWORD}`);
  console.log('  Doctor login:');
  console.log(`    Email:    ${DEMO_DOCTOR_EMAIL}`);
  console.log(`    Password: ${DEMO_DOCTOR_PASSWORD}`);
  console.log(`    Doctor code: ${DEMO_DOCTOR_CODE}`);
}

seed()
  .catch((err) => {
    console.error('Seeding failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
