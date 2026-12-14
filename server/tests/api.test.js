require('dotenv').config({ quiet: true });

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const hasDb = Boolean(process.env.TEST_DATABASE_URL);
if (hasDb) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const { toISODate } = require('../src/utils/dates');
const { totp } = require('../src/utils/totp');

const describeDb = hasDb ? describe : describe.skip;

describeDb('Sweety API', () => {
  let app;
  let pool;
  let mainUser;
  let otherUser;
  let doctorUser;
  let token;
  let otherToken;
  let doctorToken;
  let readingId;

  const stamp = Date.now();
  const mainEmail = `test-${stamp}@example.com`;
  const otherEmail = `test-other-${stamp}@example.com`;
  const doctorEmail = `test-doctor-${stamp}@example.com`;
  const pastDate = '2025-01-15';
  const notesDate = '2025-02-10';

  const auth = (value) => ({ Authorization: `Bearer ${value}` });

  function daysAgoISO(days) {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return toISODate(date);
  }

  beforeAll(async () => {
    app = require('../src/app');
    pool = require('../src/db');
    const sql = fs.readFileSync(path.join(__dirname, '../src/schema.sql'), 'utf8');
    await pool.query(sql);
    await pool.query("DELETE FROM users WHERE email LIKE 'test-%'");

    const main = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Test Patient', email: mainEmail, password: 'Password123' });
    mainUser = main.body.user;
    token = main.body.token;

    const other = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Other Patient', email: otherEmail, password: 'Password123' });
    otherUser = other.body.user;
    otherToken = other.body.token;

    const doctor = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Test Doctor', email: doctorEmail, password: 'Password123', role: 'doctor' });
    doctorUser = doctor.body.user;
    doctorToken = doctor.body.token;
  });

  afterAll(async () => {
    await pool.query("DELETE FROM users WHERE email LIKE 'test-%'");
    await pool.end();
  });

  describe('auth', () => {
    test('register returns a token and a safe user object', () => {
      expect(token).toBeTruthy();
      expect(mainUser).toMatchObject({
        email: mainEmail,
        role: 'patient',
        preferredUnit: 'mgdl',
        targetMin: 70,
        targetMax: 180,
      });
      expect(mainUser.password_hash).toBeUndefined();
      expect(mainUser.passwordHash).toBeUndefined();
    });

    test('doctor accounts get a doctor code', () => {
      expect(doctorUser.role).toBe('doctor');
      expect(doctorUser.doctorCode).toMatch(/^DOC-[A-Z2-9]{6}$/);
    });

    test('rejects a duplicate email', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Again', email: mainEmail, password: 'Password123' });
      expect(res.status).toBe(409);
      expect(res.body.error).toBe('An account with this email already exists.');
    });

    test('rejects an invalid account type', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ name: 'X', email: `test-x-${stamp}@example.com`, password: 'Password123', role: 'admin' });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Please choose a valid account type.');
    });

    test('logs in with the right password and rejects the wrong one', async () => {
      const ok = await request(app)
        .post('/api/auth/login')
        .send({ email: mainEmail, password: 'Password123' });
      expect(ok.status).toBe(200);
      expect(ok.body.token).toBeTruthy();

      const bad = await request(app)
        .post('/api/auth/login')
        .send({ email: mainEmail, password: 'wrong-password' });
      expect(bad.status).toBe(401);
      expect(bad.body.error).toBe('Invalid email or password.');
    });

    test('rejects unauthenticated access', async () => {
      const res = await request(app).get('/api/readings');
      expect(res.status).toBe(401);
    });
  });

  describe('readings', () => {
    test('creates a reading', async () => {
      const res = await request(app)
        .post('/api/readings')
        .set(auth(token))
        .send({ date: pastDate, slot: 'morning', value: 110 });
      expect(res.status).toBe(201);
      expect(res.body.reading).toMatchObject({
        date: pastDate,
        slot: 'morning',
        slotLabel: 'Morning (fasting)',
        value: 110,
      });
      readingId = res.body.reading.id;
    });

    test('enforces the validation rules with clear messages', async () => {
      const missing = await request(app)
        .post('/api/readings')
        .set(auth(token))
        .send({ date: pastDate, slot: 'after_lunch' });
      expect(missing.status).toBe(400);
      expect(missing.body.error).toBe('Please enter a glucose value.');

      const outOfRange = await request(app)
        .post('/api/readings')
        .set(auth(token))
        .send({ date: pastDate, slot: 'after_lunch', value: 39 });
      expect(outOfRange.status).toBe(400);
      expect(outOfRange.body.error).toBe('Value must be between 40 and 600 mg/dl.');

      const duplicate = await request(app)
        .post('/api/readings')
        .set(auth(token))
        .send({ date: pastDate, slot: 'morning', value: 120 });
      expect(duplicate.status).toBe(400);
      expect(duplicate.body.error).toBe('You already have a Morning (fasting) reading for this date.');

      const future = await request(app)
        .post('/api/readings')
        .set(auth(token))
        .send({ date: '2999-01-01', slot: 'after_lunch', value: 120 });
      expect(future.status).toBe(400);
      expect(future.body.error).toBe('Date cannot be in the future.');
    });

    test('stores optional notes and rejects oversized ones', async () => {
      const ok = await request(app)
        .post('/api/readings')
        .set(auth(token))
        .send({ date: notesDate, slot: 'after_breakfast', value: 150, notes: 'Taken after a long walk.' });
      expect(ok.status).toBe(201);
      expect(ok.body.reading.notes).toBe('Taken after a long walk.');

      const tooLong = await request(app)
        .post('/api/readings')
        .set(auth(token))
        .send({ date: notesDate, slot: 'after_lunch', value: 150, notes: 'x'.repeat(281) });
      expect(tooLong.status).toBe(400);
      expect(tooLong.body.error).toBe('Notes must be 280 characters or fewer.');
    });

    test('keeps readings private to their owner', async () => {
      const mine = await request(app).get(`/api/readings?date=${pastDate}`).set(auth(token));
      expect(mine.body.readings).toHaveLength(1);

      const theirs = await request(app).get(`/api/readings?date=${pastDate}`).set(auth(otherToken));
      expect(theirs.body.readings).toHaveLength(0);

      const steal = await request(app)
        .put(`/api/readings/${readingId}`)
        .set(auth(otherToken))
        .send({ date: pastDate, slot: 'morning', value: 111 });
      expect(steal.status).toBe(404);
    });

    test('updates a reading', async () => {
      const res = await request(app)
        .put(`/api/readings/${readingId}`)
        .set(auth(token))
        .send({ date: pastDate, slot: 'morning', value: 125 });
      expect(res.status).toBe(200);
      expect(res.body.reading.value).toBe(125);
    });

    test('deletes a reading and returns 404 for unknown ids', async () => {
      const res = await request(app).delete(`/api/readings/${readingId}`).set(auth(token));
      expect(res.status).toBe(204);

      const again = await request(app).delete(`/api/readings/${readingId}`).set(auth(token));
      expect(again.status).toBe(404);
      expect(again.body.error).toBe('Reading not found.');
    });

    test('supports pagination and filters', async () => {
      await request(app)
        .post('/api/readings')
        .set(auth(token))
        .send({ date: notesDate, slot: 'morning', value: 110 });
      await request(app)
        .post('/api/readings')
        .set(auth(token))
        .send({ date: notesDate, slot: 'after_lunch', value: 130 });

      const page1 = await request(app).get('/api/readings?limit=2&page=1').set(auth(token));
      expect(page1.status).toBe(200);
      expect(page1.body.limit).toBe(2);
      expect(page1.body.readings).toHaveLength(2);
      expect(page1.body.total).toBeGreaterThanOrEqual(3);

      const page2 = await request(app).get('/api/readings?limit=2&page=2').set(auth(token));
      expect(page2.body.readings[0].id).not.toBe(page1.body.readings[0].id);

      const filtered = await request(app)
        .get('/api/readings?from=2025-01-01&to=2025-12-31&slot=after_breakfast')
        .set(auth(token));
      expect(filtered.status).toBe(200);
      expect(filtered.body.readings.length).toBeGreaterThan(0);
      for (const reading of filtered.body.readings) {
        expect(reading.slot).toBe('after_breakfast');
        expect(reading.date >= '2025-01-01').toBe(true);
        expect(reading.date <= '2025-12-31').toBe(true);
      }
    });

    test('exports readings as CSV', async () => {
      const res = await request(app)
        .get(`/api/readings/export.csv?date=${notesDate}`)
        .set(auth(token));
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.text).toContain('date,slot,value_mgdl,value_mmol,notes');
      expect(res.text).toContain('2025-02-10,After breakfast,150,8.3,Taken after a long walk.');
    });
  });

  describe('reports', () => {
    beforeAll(async () => {
      const readings = [
        { date: '2025-01-15', slot: 'morning', value: 100 },
        { date: '2025-01-15', slot: 'after_lunch', value: 150 },
        { date: '2024-12-20', slot: 'after_dinner', value: 180 },
      ];
      for (const reading of readings) {
        const res = await request(app).post('/api/readings').set(auth(token)).send(reading);
        expect(res.status).toBe(201);
      }
    });

    test('daily report summarizes and lists readings by slot', async () => {
      const res = await request(app).get('/api/reports/daily?date=2025-01-15').set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.label).toBe('15 Jan 2025');
      expect(res.body.summary).toEqual({ count: 2, highest: 150, lowest: 100, average: 125 });
      expect(res.body.readings.map((r) => r.slot)).toEqual(['morning', 'after_lunch']);
    });

    test('month-to-date report covers the 1st through the selected date', async () => {
      const res = await request(app)
        .get('/api/reports/month-to-date?date=2025-01-15')
        .set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.label).toBe('1 Jan – 15 Jan 2025');
      expect(res.body.summary.count).toBe(2);
    });

    test('monthly report covers the whole previous month', async () => {
      const res = await request(app).get('/api/reports/monthly?date=2025-01-15').set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.label).toBe('1 Dec – 31 Dec 2024');
      expect(res.body.summary).toEqual({ count: 1, highest: 180, lowest: 180, average: 180 });
    });

    test('returns an empty summary when there are no readings', async () => {
      const res = await request(app).get('/api/reports/daily?date=2000-01-01').set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.summary).toEqual({ count: 0, highest: null, lowest: null, average: null });
      expect(res.body.readings).toEqual([]);
    });

    test('rejects unknown report types and bad dates', async () => {
      const unknown = await request(app).get('/api/reports/weekly?date=2025-01-15').set(auth(token));
      expect(unknown.status).toBe(404);

      const badDate = await request(app).get('/api/reports/daily?date=15-01-2025').set(auth(token));
      expect(badDate.status).toBe(400);
      expect(badDate.body.error).toBe('Please enter a valid date (YYYY-MM-DD).');
    });
  });

  describe('stats', () => {
    beforeAll(async () => {
      const readings = [
        { date: daysAgoISO(0), slot: 'morning', value: 100 },
        { date: daysAgoISO(0), slot: 'after_lunch', value: 200 },
        { date: daysAgoISO(1), slot: 'after_dinner', value: 60 },
      ];
      for (const reading of readings) {
        const res = await request(app).post('/api/readings').set(auth(token)).send(reading);
        expect(res.status).toBe(201);
      }
    });

    test('summarizes the last 7 days with time in range and estimated A1c', async () => {
      const res = await request(app).get('/api/stats?days=7').set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.summary.count).toBe(3);
      expect(res.body.summary.average).toBe(120);
      expect(res.body.summary.highest).toBe(200);
      expect(res.body.summary.lowest).toBe(60);
      expect(res.body.summary.estimatedA1c).toBe(5.8);
      expect(res.body.summary.timeInRange.counts).toMatchObject({ inRange: 1, low: 1, high: 1 });
      expect(res.body.daily).toHaveLength(2);
      expect(res.body.slots).toHaveLength(4);
    });
  });

  describe('profile', () => {
    test('returns the profile with linked doctors', async () => {
      const res = await request(app).get('/api/profile').set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe(mainEmail);
      expect(Array.isArray(res.body.linkedDoctors)).toBe(true);
    });

    test('updates name, unit preference and target range', async () => {
      const res = await request(app)
        .put('/api/profile')
        .set(auth(token))
        .send({ name: 'Renamed Patient', preferredUnit: 'mmol', targetMin: 80, targetMax: 160 });
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({
        name: 'Renamed Patient',
        preferredUnit: 'mmol',
        targetMin: 80,
        targetMax: 160,
      });

      const bad = await request(app)
        .put('/api/profile')
        .set(auth(token))
        .send({ targetMin: 200, targetMax: 100 });
      expect(bad.status).toBe(400);
      expect(bad.body.error).toBe('Target minimum must be lower than the maximum.');

      const reset = await request(app)
        .put('/api/profile')
        .set(auth(token))
        .send({ targetMin: 70, targetMax: 180 });
      expect(reset.status).toBe(200);
    });

    test('changes the password', async () => {
      const wrong = await request(app)
        .put('/api/profile/password')
        .set(auth(token))
        .send({ currentPassword: 'nope', newPassword: 'NewPassword123' });
      expect(wrong.status).toBe(400);
      expect(wrong.body.error).toBe('Your current password is incorrect.');

      const ok = await request(app)
        .put('/api/profile/password')
        .set(auth(token))
        .send({ currentPassword: 'Password123', newPassword: 'NewPassword123' });
      expect(ok.status).toBe(200);

      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: mainEmail, password: 'NewPassword123' });
      expect(login.status).toBe(200);
    });
  });

  describe('doctor access', () => {
    test('a patient links to a doctor with the doctor code', async () => {
      const res = await request(app)
        .post('/api/doctor/link')
        .set(auth(token))
        .send({ code: doctorUser.doctorCode });
      expect(res.status).toBe(201);
      expect(res.body.doctor.email).toBe(doctorEmail);

      const links = await request(app).get('/api/doctor/links').set(auth(token));
      expect(links.body.doctors.map((d) => d.email)).toContain(doctorEmail);
    });

    test('rejects an unknown doctor code', async () => {
      const res = await request(app)
        .post('/api/doctor/link')
        .set(auth(token))
        .send({ code: 'DOC-NOPE99' });
      expect(res.status).toBe(404);
      expect(res.body.error).toBe('No doctor was found with that code.');
    });

    test('the doctor sees linked patients and their reports', async () => {
      const patients = await request(app).get('/api/doctor/patients').set(auth(doctorToken));
      expect(patients.status).toBe(200);
      expect(patients.body.patients.map((p) => p.email)).toContain(mainEmail);

      const res = await request(app)
        .get(`/api/doctor/patients/${mainUser.id}/reports/daily?date=2025-01-15`)
        .set(auth(doctorToken));
      expect(res.status).toBe(200);
      expect(res.body.patient.email).toBe(mainEmail);
      expect(res.body.report.summary.count).toBe(2);
    });

    test('the doctor cannot see a patient who is not linked', async () => {
      const res = await request(app)
        .get(`/api/doctor/patients/${otherUser.id}/reports/daily?date=2025-01-15`)
        .set(auth(doctorToken));
      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Patient not found.');
    });

    test('patients cannot use the doctor-only endpoints', async () => {
      const res = await request(app).get('/api/doctor/patients').set(auth(token));
      expect(res.status).toBe(403);
      expect(res.body.error).toBe('Only doctor accounts can do that.');
    });
  });

  describe('events and treatments', () => {
    test('creates, lists, updates and deletes a treatment event', async () => {
      const created = await request(app)
        .post('/api/events')
        .set(auth(token))
        .send({ type: 'insulin', date: '2025-03-01', time: '08:30', amount: 10, unit: 'units', notes: 'Breakfast dose' });
      expect(created.status).toBe(201);
      expect(created.body.event).toMatchObject({
        type: 'insulin',
        date: '2025-03-01',
        time: '08:30',
        amount: 10,
        unit: 'units',
      });
      const id = created.body.event.id;

      const list = await request(app).get('/api/events?date=2025-03-01').set(auth(token));
      expect(list.body.events).toHaveLength(1);

      const updated = await request(app)
        .put(`/api/events/${id}`)
        .set(auth(token))
        .send({ type: 'insulin', date: '2025-03-01', time: '09:00', amount: 12, unit: 'units' });
      expect(updated.status).toBe(200);
      expect(updated.body.event.amount).toBe(12);

      const removed = await request(app).delete(`/api/events/${id}`).set(auth(token));
      expect(removed.status).toBe(204);
    });

    test('validates event input', async () => {
      const badType = await request(app)
        .post('/api/events')
        .set(auth(token))
        .send({ type: 'pizza', date: '2025-03-01' });
      expect(badType.status).toBe(400);
      expect(badType.body.error).toBe('Please choose a valid event type.');

      const future = await request(app)
        .post('/api/events')
        .set(auth(token))
        .send({ type: 'insulin', date: '2999-01-01' });
      expect(future.status).toBe(400);
      expect(future.body.error).toBe('Date cannot be in the future.');
    });
  });

  describe('CGM import', () => {
    test('imports a CSV file and lists the entries', async () => {
      const csv = 'timestamp,glucose\n2025-06-01T08:00:00Z,110\n2025-06-01T08:15:00Z,115\n';
      const res = await request(app)
        .post('/api/cgm/import')
        .set(auth(token))
        .send({ source: 'csv', csv });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ source: 'csv', imported: 2, skipped: 0 });

      const list = await request(app).get('/api/cgm?from=2025-06-01&to=2025-06-01').set(auth(token));
      expect(list.body.total).toBe(2);
    });

    test('rejects unusable CSV', async () => {
      const res = await request(app)
        .post('/api/cgm/import')
        .set(auth(token))
        .send({ source: 'csv', csv: 'a,b\n1,2' });
      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });

    test('imports from a Nightscout site', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [
          { sgv: 140, date: Date.parse('2025-06-02T08:00:00Z') },
          { sgv: 145, date: Date.parse('2025-06-02T08:05:00Z') },
        ],
      });
      try {
        const res = await request(app)
          .post('/api/cgm/import')
          .set(auth(token))
          .send({ source: 'nightscout', url: 'https://nightscout.example.com' });
        expect(res.status).toBe(201);
        expect(res.body.imported).toBe(2);
      } finally {
        fetchSpy.mockRestore();
      }
    });
  });

  describe('analytics', () => {
    test('metrics expose GMI, GRI and TIR percentages', async () => {
      const res = await request(app).get('/api/analytics/metrics?days=30').set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.summary.gmi).not.toBeNull();
      expect(res.body.summary.gri.score).toBeGreaterThanOrEqual(0);
      expect(res.body.summary.timeInRange.percent).toHaveProperty('inRange');
      expect(res.body.slots).toHaveLength(4);
      expect(res.body.streak.best).toBeGreaterThanOrEqual(1);
    });

    test('AGP returns 24 hourly percentile bands', async () => {
      const res = await request(app).get('/api/analytics/agp?days=30').set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.profile).toHaveLength(24);
      expect(res.body.profile[0]).toHaveProperty('p50');
    });

    test('insights, heatmap and achievements respond', async () => {
      const insights = await request(app).get('/api/analytics/insights?days=30').set(auth(token));
      expect(insights.status).toBe(200);
      expect(Array.isArray(insights.body.insights)).toBe(true);
      expect(insights.body.insights.length).toBeGreaterThan(0);

      const heatmap = await request(app).get('/api/analytics/heatmap?days=90').set(auth(token));
      expect(heatmap.status).toBe(200);
      expect(Array.isArray(heatmap.body.cells)).toBe(true);

      const badges = await request(app).get('/api/analytics/achievements').set(auth(token));
      expect(badges.status).toBe(200);
      expect(badges.body.achievements.length).toBeGreaterThan(0);
      expect(badges.body.achievements.find((badge) => badge.id === 'first_reading').earned).toBe(true);
      expect(badges.body.achievements.find((badge) => badge.id === 'cgm_connected').earned).toBe(true);
    });
  });

  describe('followers', () => {
    let linkId;
    let followToken;

    test('creates a follower link', async () => {
      const res = await request(app).post('/api/followers').set(auth(token)).send({ label: 'Family' });
      expect(res.status).toBe(201);
      linkId = res.body.link.id;
      followToken = res.body.link.token;

      const list = await request(app).get('/api/followers').set(auth(token));
      expect(list.body.links.map((link) => link.id)).toContain(linkId);
    });

    test('the public link shows a read-only snapshot', async () => {
      const res = await request(app).get(`/api/follow/${followToken}`);
      expect(res.status).toBe(200);
      expect(res.body.patient.name).toBeTruthy();
      expect(res.body.summary).toHaveProperty('average');
      expect(res.body.daily.length).toBeGreaterThan(0);
    });

    test('rejects an unknown token', async () => {
      const res = await request(app).get('/api/follow/not-a-real-token-123');
      expect(res.status).toBe(404);
    });

    test('revokes the link', async () => {
      const res = await request(app).delete(`/api/followers/${linkId}`).set(auth(token));
      expect(res.status).toBe(204);
      const after = await request(app).get(`/api/follow/${followToken}`);
      expect(after.status).toBe(404);
    });
  });

  describe('exports and meals', () => {
    test('exports all data as JSON', async () => {
      const res = await request(app).get('/api/export/json').set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe(mainEmail);
      expect(res.body.readings.length).toBeGreaterThan(0);
      expect(Array.isArray(res.body.events)).toBe(true);
      expect(res.body.cgmEntries.length).toBeGreaterThan(0);
    });

    test('exports a FHIR bundle', async () => {
      const res = await request(app).get('/api/export/fhir').set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.resourceType).toBe('Bundle');
      expect(res.body.entry.length).toBeGreaterThan(1);
    });

    test('estimates meal carbs from text', async () => {
      const res = await request(app)
        .post('/api/meals/estimate')
        .set(auth(token))
        .send({ description: '2 roti and dal' });
      expect(res.status).toBe(200);
      expect(res.body.source).toBe('food-table');
      expect(res.body.totalCarbs).toBe(80);

      const empty = await request(app).post('/api/meals/estimate').set(auth(token)).send({});
      expect(empty.status).toBe(400);
      expect(empty.body.error).toBe('Please describe your meal.');
    });
  });

  describe('doctor workspace extras', () => {
    test('the patient queue carries risk flags', async () => {
      const res = await request(app).get('/api/doctor/patients').set(auth(doctorToken));
      expect(res.status).toBe(200);
      const patient = res.body.patients.find((item) => item.email === mainEmail);
      expect(patient).toBeTruthy();
      expect(patient).toHaveProperty('tir_pct');
      expect(Array.isArray(patient.flags)).toBe(true);
    });

    test('adds and deletes a doctor note', async () => {
      const created = await request(app)
        .post(`/api/doctor/patients/${mainUser.id}/notes`)
        .set(auth(doctorToken))
        .send({ note: 'Review lunch-time spikes at next visit.' });
      expect(created.status).toBe(201);
      const noteId = created.body.note.id;

      const list = await request(app)
        .get(`/api/doctor/patients/${mainUser.id}/notes`)
        .set(auth(doctorToken));
      expect(list.body.notes.map((note) => note.id)).toContain(noteId);

      const removed = await request(app)
        .delete(`/api/doctor/patients/${mainUser.id}/notes/${noteId}`)
        .set(auth(doctorToken));
      expect(removed.status).toBe(204);
    });

    test('records doctor access in the patient audit trail', async () => {
      const audit = await request(app).get('/api/profile/audit').set(auth(token));
      expect(audit.status).toBe(200);
      expect(
        audit.body.entries.some(
          (entry) => entry.action === 'view_report' && entry.actor_name === 'Test Doctor'
        )
      ).toBe(true);
    });
  });

  describe('profile extras', () => {
    test('updates reminder and low-alert settings', async () => {
      const res = await request(app)
        .put('/api/profile')
        .set(auth(token))
        .send({ reminderEnabled: false, lowAlertThreshold: 65 });
      expect(res.status).toBe(200);
      expect(res.body.user.reminderEnabled).toBe(false);
      expect(res.body.user.lowAlertThreshold).toBe(65);

      const bad = await request(app)
        .put('/api/profile')
        .set(auth(token))
        .send({ lowAlertThreshold: 5 });
      expect(bad.status).toBe(400);
    });

    test('deletes an account after confirming the password', async () => {
      const email = `test-delete-${stamp}@example.com`;
      const registered = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Delete Me', email, password: 'Password123' });
      const deleteToken = registered.body.token;

      const wrong = await request(app)
        .delete('/api/profile')
        .set(auth(deleteToken))
        .send({ password: 'nope' });
      expect(wrong.status).toBe(400);

      const ok = await request(app)
        .delete('/api/profile')
        .set(auth(deleteToken))
        .send({ password: 'Password123' });
      expect(ok.status).toBe(204);

      const login = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'Password123' });
      expect(login.status).toBe(401);
    });
  });

  describe('labs and reminders', () => {
    test('adds a lab result and returns the latest value by type', async () => {
      const created = await request(app)
        .post('/api/labs')
        .set(auth(token))
        .send({ date: '2025-05-01', testType: 'hba1c', value: 6.8, unit: '%' });
      expect(created.status).toBe(201);
      expect(created.body.result).toMatchObject({ testType: 'hba1c', value: 6.8 });

      const list = await request(app).get('/api/labs').set(auth(token));
      expect(list.status).toBe(200);
      expect(list.body.latestByType.hba1c.value).toBe(6.8);
    });

    test('validates lab input', async () => {
      const badType = await request(app)
        .post('/api/labs')
        .set(auth(token))
        .send({ date: '2025-05-01', testType: 'mood', value: 1 });
      expect(badType.status).toBe(400);

      const future = await request(app)
        .post('/api/labs')
        .set(auth(token))
        .send({ date: '2999-01-01', testType: 'hba1c', value: 7 });
      expect(future.status).toBe(400);
    });

    test('creates, updates and deletes a reminder', async () => {
      const created = await request(app)
        .post('/api/reminders')
        .set(auth(token))
        .send({ kind: 'medication', label: 'Metformin', timeOfDay: '09:30' });
      expect(created.status).toBe(201);
      expect(created.body.reminder.time_of_day).toBe('09:30');
      const id = created.body.reminder.id;

      const bad = await request(app)
        .post('/api/reminders')
        .set(auth(token))
        .send({ kind: 'medication', timeOfDay: '25:00' });
      expect(bad.status).toBe(400);

      const updated = await request(app)
        .put(`/api/reminders/${id}`)
        .set(auth(token))
        .send({ kind: 'medication', label: 'Metformin', timeOfDay: '10:00', enabled: false });
      expect(updated.status).toBe(200);
      expect(updated.body.reminder.enabled).toBe(false);

      const removed = await request(app).delete(`/api/reminders/${id}`).set(auth(token));
      expect(removed.status).toBe(204);
    });
  });

  describe('alerts and notifications', () => {
    test('evaluates alerts from the latest reading', async () => {
      const res = await request(app).get('/api/alerts').set(auth(token));
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.alerts)).toBe(true);
      // A 200 mg/dl reading was logged today - above the 180 target.
      expect(res.body.alerts.map((alert) => alert.id)).toContain('high');
    });

    test('notification inbox supports read and delete', async () => {
      const inserted = await pool.query(
        "INSERT INTO notifications (user_id, kind, title, body) VALUES ($1, 'test-kind', 'Hello', 'World') RETURNING id",
        [mainUser.id]
      );
      const id = inserted.rows[0].id;

      const inbox = await request(app).get('/api/alerts/notifications').set(auth(token));
      expect(inbox.status).toBe(200);
      expect(inbox.body.notifications.map((item) => item.id)).toContain(id);

      const read = await request(app).put(`/api/alerts/notifications/${id}/read`).set(auth(token));
      expect(read.status).toBe(200);

      const removed = await request(app).delete(`/api/alerts/notifications/${id}`).set(auth(token));
      expect(removed.status).toBe(204);
    });
  });

  describe('CGM sync and Apple Health', () => {
    test('creates a sync source and syncs it now', async () => {
      const created = await request(app)
        .post('/api/cgm/sources')
        .set(auth(token))
        .send({ url: 'https://nightscout.example.com', intervalMinutes: 10 });
      expect(created.status).toBe(201);
      const id = created.body.source.id;

      const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [{ sgv: 130, date: Date.parse('2025-06-03T08:00:00Z') }],
      });
      try {
        const sync = await request(app).post(`/api/cgm/sources/${id}/sync`).set(auth(token));
        expect(sync.status).toBe(200);
        expect(sync.body.imported).toBe(1);
      } finally {
        fetchSpy.mockRestore();
      }

      const list = await request(app).get('/api/cgm/sources').set(auth(token));
      expect(list.body.sources.find((source) => source.id === id).last_status).toContain('ok');

      const removed = await request(app).delete(`/api/cgm/sources/${id}`).set(auth(token));
      expect(removed.status).toBe(204);
    });

    test('imports Apple Health XML', async () => {
      const xml =
        '<HealthData><Record type="HKQuantityTypeIdentifierBloodGlucose" unit="mg/dL" startDate="2025-06-04 08:00:00 +0530" value="105"/></HealthData>';
      const res = await request(app)
        .post('/api/cgm/import')
        .set(auth(token))
        .send({ source: 'apple-health', xml });
      expect(res.status).toBe(201);
      expect(res.body.imported).toBe(1);
    });
  });

  describe('two-factor authentication and sessions', () => {
    test('sets up TOTP and requires it on login', async () => {
      const email = `test-2fa-${stamp}@example.com`;
      const registered = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Two Fa', email, password: 'Password123' });
      const faToken = registered.body.token;

      const setup = await request(app).post('/api/profile/2fa/setup').set(auth(faToken));
      expect(setup.status).toBe(200);
      expect(setup.body.qrDataUrl).toContain('data:image/png');

      const enabled = await request(app)
        .post('/api/profile/2fa/enable')
        .set(auth(faToken))
        .send({ code: totp(setup.body.secret) });
      expect(enabled.status).toBe(200);

      const withoutCode = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'Password123' });
      expect(withoutCode.status).toBe(401);
      expect(withoutCode.body.twoFactorRequired).toBe(true);

      const withCode = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'Password123', code: totp(setup.body.secret) });
      expect(withCode.status).toBe(200);
      expect(withCode.body.user.twoFactorEnabled).toBe(true);
    });

    test('lists sessions and revokes the others', async () => {
      const second = await request(app)
        .post('/api/auth/login')
        .send({ email: mainEmail, password: 'NewPassword123' });
      expect(second.status).toBe(200);

      const current = await request(app).get('/api/profile/sessions').set(auth(second.body.token));
      expect(current.status).toBe(200);
      expect(current.body.sessions.filter((session) => session.current)).toHaveLength(1);

      const revoked = await request(app).delete('/api/profile/sessions').set(auth(second.body.token));
      expect(revoked.status).toBe(200);
      expect(revoked.body.revoked).toBeGreaterThanOrEqual(1);

      const stale = await request(app).get('/api/readings').set(auth(token));
      expect(stale.status).toBe(401);
      token = second.body.token;
    });
  });

  describe('clinics', () => {
    let clinicId;
    let clinicCode;
    let secondDoctorToken;
    let secondDoctorId;

    test('a doctor creates a clinic and another doctor joins with the code', async () => {
      const created = await request(app)
        .post('/api/clinics')
        .set(auth(doctorToken))
        .send({ name: 'Test Clinic' });
      expect(created.status).toBe(201);
      clinicId = created.body.clinic.id;
      clinicCode = created.body.clinic.code;

      const email = `test-clinic-doc-${stamp}@example.com`;
      const registered = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Second Doc', email, password: 'Password123', role: 'doctor' });
      secondDoctorToken = registered.body.token;
      secondDoctorId = registered.body.user.id;

      const joined = await request(app)
        .post('/api/clinics/join')
        .set(auth(secondDoctorToken))
        .send({ code: clinicCode });
      expect(joined.status).toBe(201);

      const mine = await request(app).get('/api/clinics/mine').set(auth(doctorToken));
      expect(mine.body.clinics.find((clinic) => clinic.id === clinicId)).toMatchObject({
        my_role: 'admin',
        member_count: 2,
      });
    });

    test('patients cannot join as staff but can link with the code', async () => {
      const joinAttempt = await request(app)
        .post('/api/clinics/join')
        .set(auth(token))
        .send({ code: clinicCode });
      expect(joinAttempt.status).toBe(403);

      const linked = await request(app)
        .post('/api/clinics/link')
        .set(auth(token))
        .send({ code: clinicCode });
      expect(linked.status).toBe(201);
    });

    test('clinic members see patients and reports, and roles are enforced', async () => {
      const patients = await request(app)
        .get(`/api/clinics/${clinicId}/patients`)
        .set(auth(secondDoctorToken));
      expect(patients.status).toBe(200);
      expect(patients.body.patients.map((patient) => patient.email)).toContain(mainEmail);

      const report = await request(app)
        .get(`/api/clinics/${clinicId}/patients/${mainUser.id}/reports/daily?date=2025-01-15`)
        .set(auth(secondDoctorToken));
      expect(report.status).toBe(200);
      expect(report.body.report.summary.count).toBe(2);

      const promote = await request(app)
        .put(`/api/clinics/${clinicId}/members/${secondDoctorId}`)
        .set(auth(doctorToken))
        .send({ role: 'nurse' });
      expect(promote.status).toBe(200);
      expect(promote.body.member.role).toBe('nurse');

      const forbidden = await request(app)
        .put(`/api/clinics/${clinicId}/members/${doctorUser.id}`)
        .set(auth(secondDoctorToken))
        .send({ role: 'admin' });
      expect(forbidden.status).toBe(403);

      const outsider = await request(app).get(`/api/clinics/${clinicId}`).set(auth(otherToken));
      expect(outsider.status).toBe(404);
    });
  });

  describe('pdf, coach, analytics extras and platform', () => {
    test('generates the AGP PDF report', async () => {
      const res = await request(app)
        .get('/api/export/agp.pdf?days=30')
        .set(auth(token))
        .buffer(true)
        .parse((response, callback) => {
          const chunks = [];
          response.on('data', (chunk) => chunks.push(chunk));
          response.on('end', () => callback(null, Buffer.concat(chunks)));
        });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.body.slice(0, 4).toString()).toBe('%PDF');
    });

    test('answers coach questions', async () => {
      const res = await request(app)
        .post('/api/coach/ask')
        .set(auth(token))
        .send({ question: 'what is my average?' });
      expect(res.status).toBe(200);
      expect(res.body.source).toBe('rules');
      expect(res.body.answer).toMatch(/average/i);
    });

    test('exposes episodes, forecast and IOB', async () => {
      const episodes = await request(app).get('/api/analytics/episodes?days=30').set(auth(token));
      expect(episodes.status).toBe(200);
      expect(episodes.body.summary).toHaveProperty('total');

      const forecastRes = await request(app).get('/api/analytics/forecast').set(auth(token));
      expect(forecastRes.status).toBe(200);
      expect(forecastRes.body).toHaveProperty('disclaimer');

      const iob = await request(app).get('/api/analytics/iob').set(auth(token));
      expect(iob.status).toBe(200);
      expect(iob.body).toHaveProperty('activeInsulin');
    });

    test('serves metrics and the OpenAPI document', async () => {
      const metrics = await request(app).get('/api/metrics');
      expect(metrics.status).toBe(200);
      expect(metrics.text).toContain('sweety_http_requests_total');

      const spec = await request(app).get('/api/openapi.yaml');
      expect(spec.status).toBe(200);
      expect(spec.text).toContain('openapi: 3.0.3');
    });
  });
});
