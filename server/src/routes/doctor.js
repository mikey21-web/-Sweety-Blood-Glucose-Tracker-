const express = require('express');
const pool = require('../db');
const authRequired = require('../middleware/auth');
const { buildReport, isRangeType } = require('../services/reports');
const { validateDateInput } = require('../utils/validation');

const router = express.Router();
router.use(authRequired);

async function requireDoctor(req, res, next) {
  try {
    const result = await pool.query('SELECT role FROM users WHERE id = $1', [req.userId]);
    if (result.rows[0]?.role !== 'doctor') {
      return res.status(403).json({ error: 'Only doctor accounts can do that.' });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

async function isLinked(doctorId, patientId) {
  const result = await pool.query(
    'SELECT id FROM doctor_patients WHERE doctor_id = $1 AND patient_id = $2',
    [doctorId, patientId]
  );
  return result.rowCount > 0;
}

// ---- patient side: connect to a doctor with their code ----

router.post('/link', async (req, res, next) => {
  try {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    if (!code) return res.status(400).json({ error: "Please enter your doctor's code." });

    const doctor = await pool.query(
      "SELECT id, name, email FROM users WHERE doctor_code = $1 AND role = 'doctor'",
      [code]
    );
    if (doctor.rowCount === 0) {
      return res.status(404).json({ error: 'No doctor was found with that code.' });
    }
    if (doctor.rows[0].id === req.userId) {
      return res.status(400).json({ error: 'You cannot link your own account.' });
    }

    await pool.query(
      'INSERT INTO doctor_patients (doctor_id, patient_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [doctor.rows[0].id, req.userId]
    );
    return res.status(201).json({ doctor: doctor.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.get('/links', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.name, u.email
       FROM doctor_patients dp
       JOIN users u ON u.id = dp.doctor_id
       WHERE dp.patient_id = $1
       ORDER BY u.name`,
      [req.userId]
    );
    return res.json({ doctors: result.rows });
  } catch (err) {
    return next(err);
  }
});

router.delete('/links/:doctorId', async (req, res, next) => {
  try {
    const doctorId = Number(req.params.doctorId);
    const result = await pool.query(
      'DELETE FROM doctor_patients WHERE doctor_id = $1 AND patient_id = $2 RETURNING id',
      [doctorId, req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Connection not found.' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

// ---- doctor side: triage queue of patients who shared access ----

router.get('/patients', requireDoctor, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.name, u.email,
              MAX(r.reading_date)::text AS last_reading,
              COUNT(r.id)::int AS readings_14d,
              ROUND(AVG(r.value)::numeric, 1)::float AS avg_14d,
              COUNT(r.id) FILTER (WHERE r.value < 70)::int AS lows_14d,
              COUNT(r.id) FILTER (WHERE r.value > 250)::int AS highs_14d,
              COUNT(r.id) FILTER (WHERE r.value BETWEEN u.target_min AND u.target_max)::int AS in_range_14d
       FROM doctor_patients dp
       JOIN users u ON u.id = dp.patient_id
       LEFT JOIN readings r ON r.user_id = u.id AND r.reading_date >= CURRENT_DATE - 14
       WHERE dp.doctor_id = $1
       GROUP BY u.id
       ORDER BY u.name`,
      [req.userId]
    );

    const patients = result.rows.map((row) => {
      const tirPct = row.readings_14d
        ? Math.round((row.in_range_14d / row.readings_14d) * 1000) / 10
        : null;
      const flags = [];
      if (!row.last_reading) flags.push('No readings yet');
      if (row.lows_14d > 0) flags.push(`${row.lows_14d} low reading${row.lows_14d === 1 ? '' : 's'} in 14 days`);
      if (row.highs_14d > 0) flags.push(`${row.highs_14d} very high reading${row.highs_14d === 1 ? '' : 's'}`);
      if (tirPct !== null && tirPct < 50) flags.push(`Time in range ${tirPct}%`);
      return { ...row, tir_pct: tirPct, flags, attention: flags.length > 0 };
    });

    return res.json({ patients });
  } catch (err) {
    return next(err);
  }
});

router.delete('/patients/:patientId', requireDoctor, async (req, res, next) => {
  try {
    const patientId = Number(req.params.patientId);
    const result = await pool.query(
      'DELETE FROM doctor_patients WHERE doctor_id = $1 AND patient_id = $2 RETURNING id',
      [req.userId, patientId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Patient not found.' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

router.get('/patients/:patientId/reports/:type', requireDoctor, async (req, res, next) => {
  try {
    const patientId = Number(req.params.patientId);
    const { type } = req.params;
    if (!Number.isInteger(patientId) || patientId <= 0) {
      return res.status(404).json({ error: 'Patient not found.' });
    }
    if (!isRangeType(type)) return res.status(404).json({ error: 'Unknown report type.' });

    const error = validateDateInput(req.query.date);
    if (error) return res.status(400).json({ error });
    const date = String(req.query.date).trim();

    if (!(await isLinked(req.userId, patientId))) {
      return res.status(404).json({ error: 'Patient not found.' });
    }

    const patient = await pool.query('SELECT id, name, email FROM users WHERE id = $1', [patientId]);
    const report = await buildReport(patientId, type, date);

    // Access to someone else's medical data is recorded for transparency.
    await pool.query(
      'INSERT INTO audit_logs (actor_id, subject_id, action) VALUES ($1, $2, $3)',
      [req.userId, patientId, 'view_report']
    );

    return res.json({ patient: patient.rows[0], report });
  } catch (err) {
    return next(err);
  }
});

// ---- doctor notes ----

router.get('/patients/:patientId/notes', requireDoctor, async (req, res, next) => {
  try {
    const patientId = Number(req.params.patientId);
    if (!(await isLinked(req.userId, patientId))) {
      return res.status(404).json({ error: 'Patient not found.' });
    }
    const result = await pool.query(
      `SELECT id, note, created_at FROM doctor_notes
       WHERE doctor_id = $1 AND patient_id = $2
       ORDER BY created_at DESC`,
      [req.userId, patientId]
    );
    return res.json({ notes: result.rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/patients/:patientId/notes', requireDoctor, async (req, res, next) => {
  try {
    const patientId = Number(req.params.patientId);
    const note = String(req.body?.note ?? '').trim();
    if (!note) return res.status(400).json({ error: 'Please write a note.' });
    if (note.length > 2000) return res.status(400).json({ error: 'Notes must be 2000 characters or fewer.' });

    if (!(await isLinked(req.userId, patientId))) {
      return res.status(404).json({ error: 'Patient not found.' });
    }

    const result = await pool.query(
      `INSERT INTO doctor_notes (doctor_id, patient_id, note)
       VALUES ($1, $2, $3) RETURNING id, note, created_at`,
      [req.userId, patientId, note]
    );
    return res.status(201).json({ note: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/patients/:patientId/notes/:noteId', requireDoctor, async (req, res, next) => {
  try {
    const result = await pool.query(
      'DELETE FROM doctor_notes WHERE id = $1 AND doctor_id = $2 RETURNING id',
      [Number(req.params.noteId), req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Note not found.' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
