CREATE TABLE IF NOT EXISTS users (
  id                SERIAL PRIMARY KEY,
  name              TEXT NOT NULL,
  email             TEXT NOT NULL UNIQUE,
  password_hash     TEXT NOT NULL,
  role              TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'doctor')),
  preferred_unit    TEXT NOT NULL DEFAULT 'mgdl' CHECK (preferred_unit IN ('mgdl', 'mmol')),
  target_min        INTEGER NOT NULL DEFAULT 70 CHECK (target_min BETWEEN 40 AND 599),
  target_max        INTEGER NOT NULL DEFAULT 180 CHECK (target_max BETWEEN 41 AND 600),
  doctor_code       TEXT UNIQUE,
  reminder_enabled  BOOLEAN NOT NULL DEFAULT true,
  low_alert_threshold INTEGER NOT NULL DEFAULT 70 CHECK (low_alert_threshold BETWEEN 40 AND 300),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (target_min < target_max)
);

CREATE TABLE IF NOT EXISTS readings (
  id           SERIAL PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reading_date DATE NOT NULL,
  slot         TEXT NOT NULL CHECK (slot IN ('morning', 'after_breakfast', 'after_lunch', 'after_dinner')),
  value        INTEGER NOT NULL CHECK (value BETWEEN 40 AND 600),
  notes        TEXT,
  context      TEXT CHECK (context IN ('fasting', 'pre_meal', 'post_meal', 'bedtime', 'random')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, reading_date, slot)
);

CREATE INDEX IF NOT EXISTS idx_readings_user_date ON readings (user_id, reading_date);

CREATE TABLE IF NOT EXISTS events (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('insulin', 'carbs', 'medication', 'exercise', 'weight', 'note')),
  event_date DATE NOT NULL,
  event_time TIME,
  amount     NUMERIC(10, 2),
  unit       TEXT,
  notes      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_events_user_date ON events (user_id, event_date);

CREATE TABLE IF NOT EXISTS cgm_entries (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ NOT NULL,
  value       INTEGER NOT NULL CHECK (value BETWEEN 20 AND 600),
  source      TEXT NOT NULL DEFAULT 'import',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, recorded_at, source)
);

CREATE INDEX IF NOT EXISTS idx_cgm_user_time ON cgm_entries (user_id, recorded_at);

CREATE TABLE IF NOT EXISTS follower_links (
  id         SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label      TEXT,
  token      TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS doctor_notes (
  id         SERIAL PRIMARY KEY,
  doctor_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_doctor_notes_pair ON doctor_notes (doctor_id, patient_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id         SERIAL PRIMARY KEY,
  actor_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  subject_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  action     TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_subject ON audit_logs (subject_id, created_at DESC);

CREATE TABLE IF NOT EXISTS doctor_patients (
  id         SERIAL PRIMARY KEY,
  doctor_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (doctor_id, patient_id),
  CHECK (doctor_id <> patient_id)
);

CREATE INDEX IF NOT EXISTS idx_doctor_patients_doctor ON doctor_patients (doctor_id);

-- Upgrades for databases created by an earlier version of this schema.
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'patient';
ALTER TABLE users ADD COLUMN IF NOT EXISTS preferred_unit TEXT NOT NULL DEFAULT 'mgdl';
ALTER TABLE users ADD COLUMN IF NOT EXISTS target_min INTEGER NOT NULL DEFAULT 70;
ALTER TABLE users ADD COLUMN IF NOT EXISTS target_max INTEGER NOT NULL DEFAULT 180;
ALTER TABLE users ADD COLUMN IF NOT EXISTS doctor_code TEXT UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reminder_enabled BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS low_alert_threshold INTEGER NOT NULL DEFAULT 70;
ALTER TABLE readings ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE readings ADD COLUMN IF NOT EXISTS context TEXT;

-- ---- v4: sessions, 2FA, labs, notifications, reminders, live sync, clinics ----

ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_secret TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS alerts_enabled BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_reminders BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS sessions (
  id          UUID PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS lab_results (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  result_date DATE NOT NULL,
  test_type   TEXT NOT NULL,
  value       NUMERIC(8, 2) NOT NULL,
  unit        TEXT,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lab_results_user ON lab_results (user_id, result_date DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT,
  read       BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS reminders (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('reading', 'medication')),
  label       TEXT,
  time_of_day TIME NOT NULL,
  enabled     BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cgm_sources (
  id               SERIAL PRIMARY KEY,
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider         TEXT NOT NULL DEFAULT 'nightscout' CHECK (provider IN ('nightscout')),
  url              TEXT NOT NULL,
  token            TEXT,
  interval_minutes INTEGER NOT NULL DEFAULT 5,
  enabled          BOOLEAN NOT NULL DEFAULT true,
  last_synced_at   TIMESTAMPTZ,
  last_status      TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clinics (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  code       TEXT NOT NULL UNIQUE,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clinic_members (
  id         SERIAL PRIMARY KEY,
  clinic_id  INTEGER NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL DEFAULT 'doctor' CHECK (role IN ('admin', 'doctor', 'nurse')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, user_id)
);

CREATE TABLE IF NOT EXISTS clinic_patients (
  id         SERIAL PRIMARY KEY,
  clinic_id  INTEGER NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, patient_id)
);
