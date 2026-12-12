const path = require('node:path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const { rateLimit } = require('express-rate-limit');

const { observability, metricsRoute } = require('./middleware/observability');

const authRoutes = require('./routes/auth');
const profileRoutes = require('./routes/profile');
const readingsRoutes = require('./routes/readings');
const reportsRoutes = require('./routes/reports');
const statsRoutes = require('./routes/stats');
const doctorRoutes = require('./routes/doctor');
const eventsRoutes = require('./routes/events');
const cgmRoutes = require('./routes/cgm');
const analyticsRoutes = require('./routes/analytics');
const followersRoutes = require('./routes/followers');
const followRoutes = require('./routes/follow');
const mealsRoutes = require('./routes/meals');
const exportRoutes = require('./routes/export');
const labsRoutes = require('./routes/labs');
const remindersRoutes = require('./routes/reminders');
const alertsRoutes = require('./routes/alerts');
const clinicsRoutes = require('./routes/clinics');
const coachRoutes = require('./routes/coach');

const app = express();

const origins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(',').map((origin) => origin.trim())
  : true;

app.use(helmet());
app.use(compression());
app.use(cors({ origin: origins }));
app.use(express.json({ limit: '5mb' }));
app.use(observability);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' },
});

const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.get('/api/metrics', metricsRoute);
app.get('/api/openapi.yaml', (req, res) => {
  res.type('text/yaml');
  res.sendFile(path.join(__dirname, 'openapi.yaml'));
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/readings', readingsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/doctor', doctorRoutes);
app.use('/api/clinics', clinicsRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/cgm', cgmRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/followers', followersRoutes);
app.use('/api/follow', publicLimiter, followRoutes);
app.use('/api/meals', mealsRoutes);
app.use('/api/export', exportRoutes);
app.use('/api/labs', labsRoutes);
app.use('/api/reminders', remindersRoutes);
app.use('/api/alerts', alertsRoutes);
app.use('/api/coach', coachRoutes);

app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

module.exports = app;
