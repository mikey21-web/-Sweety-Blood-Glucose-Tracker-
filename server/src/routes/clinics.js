const express = require('express');
const crypto = require('node:crypto');
const pool = require('../db');
const authRequired = require('../middleware/auth');
const { buildReport, isRangeType } = require('../services/reports');
const { validateDateInput } = require('../utils/validation');

const router = express.Router();
router.use(authRequired);

const MEMBER_ROLES = ['admin', 'doctor', 'nurse'];

function generateCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (const byte of bytes) code += alphabet[byte % alphabet.length];
  return `CLN-${code}`;
}

async function membership(clinicId, userId) {
  const result = await pool.query(
    'SELECT role FROM clinic_members WHERE clinic_id = $1 AND user_id = $2',
    [clinicId, userId]
  );
  return result.rows[0]?.role || null;
}

router.post('/', async (req, res, next) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    if (name.length < 2) return res.status(400).json({ error: 'Please enter a clinic name.' });
    if (name.length > 100) return res.status(400).json({ error: 'Clinic name is too long.' });

    const user = await pool.query('SELECT role FROM users WHERE id = $1', [req.userId]);
    if (user.rows[0]?.role !== 'doctor') {
      return res.status(403).json({ error: 'Only doctor accounts can create a clinic.' });
    }

    const clinic = await pool.query(
      'INSERT INTO clinics (name, code, created_by) VALUES ($1, $2, $3) RETURNING id, name, code',
      [name, generateCode(), req.userId]
    );
    await pool.query(
      "INSERT INTO clinic_members (clinic_id, user_id, role) VALUES ($1, $2, 'admin')",
      [clinic.rows[0].id, req.userId]
    );
    return res.status(201).json({ clinic: { ...clinic.rows[0], myRole: 'admin' } });
  } catch (err) {
    return next(err);
  }
});

router.post('/join', async (req, res, next) => {
  try {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    if (!code) return res.status(400).json({ error: 'Please enter a clinic code.' });

    const user = await pool.query('SELECT role FROM users WHERE id = $1', [req.userId]);
    if (user.rows[0]?.role !== 'doctor') {
      return res.status(403).json({ error: 'Only doctor accounts can join a clinic.' });
    }

    const clinic = await pool.query('SELECT id, name, code FROM clinics WHERE code = $1', [code]);
    if (clinic.rowCount === 0) return res.status(404).json({ error: 'No clinic found with that code.' });

    await pool.query(
      "INSERT INTO clinic_members (clinic_id, user_id, role) VALUES ($1, $2, 'doctor') ON CONFLICT (clinic_id, user_id) DO NOTHING",
      [clinic.rows[0].id, req.userId]
    );
    return res.status(201).json({ clinic: clinic.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.get('/mine', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT c.id, c.name, c.code, m.role AS my_role,
              (SELECT COUNT(*)::int FROM clinic_members cm WHERE cm.clinic_id = c.id) AS member_count,
              (SELECT COUNT(*)::int FROM clinic_patients cp WHERE cp.clinic_id = c.id) AS patient_count
       FROM clinic_members m
       JOIN clinics c ON c.id = m.clinic_id
       WHERE m.user_id = $1
       ORDER BY c.name`,
      [req.userId]
    );
    return res.json({ clinics: result.rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const clinicId = Number(req.params.id);
    const myRole = await membership(clinicId, req.userId);
    if (!myRole) return res.status(404).json({ error: 'Clinic not found.' });

    const [clinic, members, patients] = await Promise.all([
      pool.query('SELECT id, name, code FROM clinics WHERE id = $1', [clinicId]),
      pool.query(
        `SELECT u.id, u.name, u.email, m.role
         FROM clinic_members m JOIN users u ON u.id = m.user_id
         WHERE m.clinic_id = $1 ORDER BY m.role, u.name`,
        [clinicId]
      ),
      pool.query(
        `SELECT u.id, u.name, u.email
         FROM clinic_patients cp JOIN users u ON u.id = cp.patient_id
         WHERE cp.clinic_id = $1 ORDER BY u.name`,
        [clinicId]
      ),
    ]);
    return res.json({
      clinic: clinic.rows[0],
      myRole,
      members: members.rows,
      patients: patients.rows,
    });
  } catch (err) {
    return next(err);
  }
});

router.put('/:id/members/:userId', async (req, res, next) => {
  try {
    const clinicId = Number(req.params.id);
    const myRole = await membership(clinicId, req.userId);
    if (myRole !== 'admin') return res.status(403).json({ error: 'Only clinic admins can do that.' });

    const role = String(req.body?.role ?? '');
    if (!MEMBER_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Please choose a valid clinic role.' });
    }
    const result = await pool.query(
      'UPDATE clinic_members SET role = $1 WHERE clinic_id = $2 AND user_id = $3 RETURNING user_id, role',
      [role, clinicId, Number(req.params.userId)]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Member not found.' });
    return res.json({ member: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id/members/:userId', async (req, res, next) => {
  try {
    const clinicId = Number(req.params.id);
    const targetId = Number(req.params.userId);
    const myRole = await membership(clinicId, req.userId);
    if (!myRole) return res.status(404).json({ error: 'Clinic not found.' });
    if (myRole !== 'admin' && targetId !== req.userId) {
      return res.status(403).json({ error: 'Only clinic admins can remove other members.' });
    }
    const result = await pool.query(
      'DELETE FROM clinic_members WHERE clinic_id = $1 AND user_id = $2 RETURNING user_id',
      [clinicId, targetId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Member not found.' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

router.post('/link', async (req, res, next) => {
  try {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    if (!code) return res.status(400).json({ error: 'Please enter a clinic code.' });

    const clinic = await pool.query('SELECT id, name FROM clinics WHERE code = $1', [code]);
    if (clinic.rowCount === 0) return res.status(404).json({ error: 'No clinic found with that code.' });

    await pool.query(
      'INSERT INTO clinic_patients (clinic_id, patient_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [clinic.rows[0].id, req.userId]
    );
    return res.status(201).json({ clinic: clinic.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/patients', async (req, res, next) => {
  try {
    const clinicId = Number(req.params.id);
    const myRole = await membership(clinicId, req.userId);
    if (!myRole) return res.status(404).json({ error: 'Clinic not found.' });

    const result = await pool.query(
      `SELECT u.id, u.name, u.email,
              MAX(r.reading_date)::text AS last_reading,
              COUNT(r.id)::int AS readings_14d,
              ROUND(AVG(r.value)::numeric, 1)::float AS avg_14d,
              COUNT(r.id) FILTER (WHERE r.value < 70)::int AS lows_14d,
              COUNT(r.id) FILTER (WHERE r.value > 250)::int AS highs_14d,
              COUNT(r.id) FILTER (WHERE r.value BETWEEN u.target_min AND u.target_max)::int AS in_range_14d
       FROM clinic_patients cp
       JOIN users u ON u.id = cp.patient_id
       LEFT JOIN readings r ON r.user_id = u.id AND r.reading_date >= CURRENT_DATE - 14
       WHERE cp.clinic_id = $1
       GROUP BY u.id
       ORDER BY u.name`,
      [clinicId]
    );

    const patients = result.rows.map((row) => {
      const tirPct = row.readings_14d
        ? Math.round((row.in_range_14d / row.readings_14d) * 1000) / 10
        : null;
      const flags = [];
      if (!row.last_reading) flags.push('No readings yet');
      if (row.lows_14d > 0) flags.push(`${row.lows_14d} low reading${row.lows_14d === 1 ? '' : 's'}`);
      if (row.highs_14d > 0) flags.push(`${row.highs_14d} very high reading${row.highs_14d === 1 ? '' : 's'}`);
      if (tirPct !== null && tirPct < 50) flags.push(`Time in range ${tirPct}%`);
      return { ...row, tir_pct: tirPct, flags, attention: flags.length > 0 };
    });

    return res.json({ myRole, patients });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id/patients/:patientId', async (req, res, next) => {
  try {
    const clinicId = Number(req.params.id);
    const myRole = await membership(clinicId, req.userId);
    if (!myRole) return res.status(404).json({ error: 'Clinic not found.' });
    if (!['admin', 'doctor'].includes(myRole)) {
      return res.status(403).json({ error: 'Nurses cannot remove patients.' });
    }
    const result = await pool.query(
      'DELETE FROM clinic_patients WHERE clinic_id = $1 AND patient_id = $2 RETURNING id',
      [clinicId, Number(req.params.patientId)]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Patient not found.' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/patients/:patientId/reports/:type', async (req, res, next) => {
  try {
    const clinicId = Number(req.params.id);
    const patientId = Number(req.params.patientId);
    const { type } = req.params;

    const myRole = await membership(clinicId, req.userId);
    if (!myRole) return res.status(404).json({ error: 'Clinic not found.' });
    if (!isRangeType(type)) return res.status(404).json({ error: 'Unknown report type.' });

    const error = validateDateInput(req.query.date);
    if (error) return res.status(400).json({ error });
    const date = String(req.query.date).trim();

    const linked = await pool.query(
      'SELECT id FROM clinic_patients WHERE clinic_id = $1 AND patient_id = $2',
      [clinicId, patientId]
    );
    if (linked.rowCount === 0) return res.status(404).json({ error: 'Patient not found.' });

    const patient = await pool.query('SELECT id, name, email FROM users WHERE id = $1', [patientId]);
    const report = await buildReport(patientId, type, date);
    await pool.query(
      'INSERT INTO audit_logs (actor_id, subject_id, action) VALUES ($1, $2, $3)',
      [req.userId, patientId, 'view_report_clinic']
    );

    return res.json({ patient: patient.rows[0], report, myRole });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
