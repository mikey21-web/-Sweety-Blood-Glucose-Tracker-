# Sweety – Blood Glucose Tracker

A product-grade diabetes tracking web app: patients log readings and treatments, import CGM data, and get clinical-grade analytics (AGP, GMI, GRI, Time-in-Range); doctors follow their patients with a triage queue; caregivers get read-only follow links; and all data is exportable in open formats.

Built with **Node.js + Express**, **PostgreSQL**, **React (Vite)**, **Redis** and **BullMQ**.

**Live demo:** https://client-ten-iota-89.vercel.app · API: https://server-eta-livid-90.vercel.app/api/health · Demo accounts below (`demo@sweety.app` / `Demo1234!`).

![Dashboard](docs/screenshots/02-dashboard.png)

## The problem it solves

Diabetes care is a feedback loop: **capture → understand → act → share**. Most simple logbooks only capture, so the data never turns into decisions, and the doctor sees a summary once every three months.

Sweety closes the loop:

- **Capture** – 4 daily fingerstick slots, treatments, and continuous sensor data (CSV / Nightscout).
- **Understand** – the same metrics clinicians use (AGP, GMI, CV%, GRI, 5-range Time-in-Range), plus plain-language insights.
- **Act** – pattern detection, target ranges, low alerts, per-slot comparisons.
- **Share** – a doctor workspace with notes and an access audit trail, and read-only caregiver follow links.

## Features

**Patient**

- Sign up / log in (bcrypt-hashed passwords, JWT, **TOTP 2FA**), private data per account.
- Add / edit / delete readings for 4 time slots with optional notes, full validation with clear messages.
- Daily, month-to-date and monthly reports (highest / lowest / average / count, empty states).
- **Clinical analytics**: AGP percentile chart, GMI, %CV, GRI (score + zone), 5-bucket Time-in-Range, 7-day rolling trend, per-slot averages, 90-day heatmap, streaks and achievements.
- **Plain-language insights** generated from your own data (lows, variability, trends, slot patterns).
- **Coach chat**: ask questions about your data and get rule-based or optional AI answers grounded in your last 30 days.
- **Timeline**: unified view of readings, treatments and CGM hourly averages on the same day.
- **Treatments**: insulin, carbs, medication, exercise, weight, notes – on the same timeline as glucose.
- **CGM ingestion**: CSV import (Dexcom Clarity, LibreView, generic; mg/dl or mmol/L), Nightscout import, **live sync every 15 min** and **Apple Health XML import**.
- **Meal carb estimator**: food-table estimate, or an AI model when an OpenAI-compatible key is configured.
- **Lab results**: log HbA1c, ketones, blood pressure, LDL, creatinine, weight – auto-compares HbA1c to GMI.
- **Reminders**: recurring reading or medication reminders (worker-created notifications + optional email).
- **Alerts**: urgent-low, low, high, urgent-high, predicted-low, stale-data flags in-app.
- **PDF export**: AGP report as a shareable PDF (14/30/90 days).
- History with filters, pagination and CSV export; mg/dl ↔ mmol/L; personal target range and low-alert threshold; password change; dark mode; printable report.

**Doctor**

- Doctor accounts with a shareable code; patients connect (consent) with that code.
- **Clinic workspace**: create or join a clinic (code-based), invite staff (admin/doctor/nurse), link patients, see a shared patient queue with risk flags, view audited reports, add private notes.
- Triage queue with 14-day average, Time-in-Range and automatic risk flags (lows, very highs, low TIR).
- View a patient's daily / month-to-date / monthly reports; private clinical notes.
- Every report view is recorded in the patient's audit trail.

**Caregiver**

- Read-only follow links with a big latest value, low/high alert, 14-day summary and trend chart. **Browser push notifications** on new low/high readings. Revocable by the patient.

**Data rights**

- Export everything as CSV, JSON, **FHIR R4** or **AGP PDF**; delete the account (password-confirmed) with cascade delete.

**Platform**

- PWA (installable, offline shell), dark mode, accessible forms, responsive layout, print styles.

## Screenshots

| Log in | Dashboard |
| ------ | --------- |
| ![Login](docs/screenshots/01-login.png) | ![Dashboard](docs/screenshots/02-dashboard.png) |

| History | Profile |
| ------- | ------- |
| ![History](docs/screenshots/03-history.png) | ![Profile](docs/screenshots/04-profile.png) |

| Doctor view | Validation error |
| ----------- | ---------------- |
| ![Doctor](docs/screenshots/05-doctor.png) | ![Validation](docs/screenshots/06-validation-error.png) |

| Import & export | Caregiver follow view |
| --------------- | --------------------- |
| ![Data](docs/screenshots/07-data.png) | ![Follow](docs/screenshots/08-follow.png) |

| Dark mode |
| --------- |
| ![Dark mode](docs/screenshots/09-dark.png) |

## Tech stack

| Layer      | Choice                                                    |
| ---------- | --------------------------------------------------------- |
| API        | Node.js, Express 5                                        |
| Database   | PostgreSQL 16 (`pg`, plain SQL, constraints)               |
| Auth       | bcryptjs + JSON Web Tokens                                |
| Cache      | Redis (report/analytics caching, version-key invalidation) |
| Jobs       | BullMQ + scheduled daily reminder worker                  |
| Client     | React 19, React Router, Recharts, Vite                     |
| PWA        | Manifest + service-worker app shell                       |
| Server tests | Jest + Supertest (unit + live API integration)          |
| Client tests | Vitest + React Testing Library                          |
| Delivery   | Docker Compose (Postgres, Redis, API, worker, nginx web)  |

## Project structure

```
sweety/
├── server/
│   ├── src/
│   │   ├── app.js                # Express app (routes, security middleware)
│   │   ├── server.js             # HTTP entrypoint (+ optional AUTO_MIGRATE)
│   │   ├── db.js                 # PostgreSQL pool
│   │   ├── cache.js              # Redis cache with graceful fallback
│   │   ├── schema.sql            # Tables, constraints, indexes
│   │   ├── setup-db.js           # Applies schema.sql
│   │   ├── seed.js               # Demo patient, doctor, CGM data, follower link
│   │   ├── middleware/auth.js    # Bearer-token middleware
│   │   ├── routes/               # auth, profile, readings, reports, stats,
│   │   │                         # doctor, events, cgm, analytics, followers,
│   │   │                         # follow, meals, export
│   │   ├── services/             # reports.js, analytics.js
│   │   ├── utils/                # validation, dates, slots, stats, units, csv,
│   │   │                         # cgm-import, fhir, foods, ai, insights, achievements
│   │   └── jobs/worker.js         # BullMQ reminder worker
│   ├── tests/                   # validation, stats, clinical, import-export, live API
│   └── Dockerfile
├── client/
│   ├── public/                  # manifest, service worker, icons
│   ├── src/
│   │   ├── App.jsx              # Routes + session (+ public follow route)
│   │   ├── api.js               # fetch wrapper, CSV download, session storage
│   │   ├── pages/               # AuthPage, Dashboard, History, ImportExport,
│   │   │                        # Profile, Doctor, FollowPage
│   │   ├── components/          # Layout, ReadingForm, ReadingList, ReportCard,
│   │   │                        # StatsCards, AgpChart, GlucoseChart, SlotChart,
│   │   │                        # TimeInRangeBar, InsightsList, Heatmap,
│   │   │                        # Achievements, TreatmentsPanel, MealEstimator
│   │   ├── utils.js             # slots, unit conversion, date formatting
│   │   └── styles.css           # Light + dark theme + print styles
│   ├── nginx.conf              # SPA fallback + /api proxy
│   └── Dockerfile
├── docker/initdb/              # creates the test database on first start
├── docker-compose.yml          # db, redis, server, worker, client
├── .github/workflows/ci.yml    # server tests, client tests, client build
├── .env.example
└── docs/screenshots/
```

## Getting started (local development)

### Prerequisites

- Node.js 18+ and npm
- PostgreSQL 14+ (or Docker)
- Redis (optional – the API runs without it; Docker makes it easy)

### 1. Install dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### 2. Start PostgreSQL (and Redis)

```bash
docker compose up -d db redis
```

PostgreSQL on `localhost:5432` (`sweety` / `sweety`, databases `sweety` and `sweety_test`), Redis on `localhost:6379`.

Using your own PostgreSQL? Create the databases:

```sql
CREATE DATABASE sweety;
CREATE DATABASE sweety_test;
```

### 3. Environment variables

```bash
cp .env.example server/.env    # edit if your URLs or JWT secret differ
```

Create `client/.env`:

```
VITE_API_URL=/api
```

`/api` works in dev through Vite's proxy and in Docker through nginx. Every variable is documented in [`.env.example`](.env.example); no real secrets are committed.

### 4. Set up the database

```bash
cd server
npm run db:setup   # tables, constraints and indexes
npm run seed       # demo patient, doctor, ~100 readings, CGM data, events
```

Seeded accounts:

| Role    | Email             | Password    | Notes                          |
| ------- | ----------------- | ----------- | ------------------------------ |
| Patient | `demo@sweety.app`  | `Demo1234!` | 45 days of readings + CGM data |
| Doctor  | `doc@sweety.app`   | `Demo1234!` | Code `DOC-DEMO1`, linked to the demo patient |

### 5. Run the app

```bash
# terminal 1
cd server && npm run dev        # API on http://localhost:4000

# terminal 2
cd client && npm run dev       # UI on http://localhost:5173

# terminal 3 (optional – needs Redis)
cd server && npm run worker
```

## Run everything with Docker

```bash
docker compose up -d --build
docker compose exec server node src/seed.js   # optional demo data
```

Open **http://localhost:8080**. The stack runs PostgreSQL, Redis, the API, the reminder worker, and the React app served by nginx (which proxies `/api`).

## Scripts

| Where  | Command              | What it does                              |
| ------ | -------------------- | ----------------------------------------- |
| server | `npm run dev`        | API with nodemon                          |
| server | `npm start`          | API                                       |
| server | `npm run db:setup`   | Apply `schema.sql`                        |
| server | `npm run seed`       | Demo patient + doctor + data              |
| server | `npm run worker`     | BullMQ reminder worker (daily at 20:00)   |
| server | `npm run worker:once`| Run the reminder job once and exit         |
| server | `npm test`           | Jest: unit + API integration tests        |
| client | `npm run dev`        | Vite dev server                           |
| client | `npm run build`      | Production build                          |
| client | `npm test`           | Vitest + React Testing Library            |

## Database

| Table            | Purpose                                                        |
| ---------------- | -------------------------------------------------------------- |
| `users`          | Account, role, unit preference, target range, doctor code, alert settings |
| `readings`       | Fingerstick readings – `UNIQUE (user_id, reading_date, slot)`, `CHECK (value BETWEEN 40 AND 600)`, notes, context |
| `events`          | Insulin, carbs, medication, exercise, weight, notes            |
| `cgm_entries`     | Sensor data – `UNIQUE (user_id, recorded_at, source)`           |
| `doctor_patients` | Consented doctor ↔ patient link                                |
| `doctor_notes`    | Private clinical notes per doctor/patient                      |
| `follower_links`  | Revocable caregiver tokens                                     |
| `audit_logs`      | Who viewed whose reports, when                                  |

## API reference

All routes except register/login and the public follow view require `Authorization: Bearer <token>`.

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| POST | `/api/auth/register` | `{ name, email, password, role? }` → token |
| POST | `/api/auth/login` | `{ email, password }` → token |
| GET | `/api/auth/me` | Current user |
| GET | `/api/profile` | Profile + linked doctors |
| PUT | `/api/profile` | Name, unit, target range, reminder, low alert |
| PUT | `/api/profile/password` | Change password |
| GET | `/api/profile/audit` | Who viewed your reports |
| DELETE | `/api/profile` | Delete account `{ password }` |
| GET | `/api/readings?date=&from=&to=&slot=&page=&limit=` | Own readings (filtered, paginated) |
| GET | `/api/readings/export.csv` | CSV export |
| POST | `/api/readings` | `{ date, slot, value, notes? }` |
| PUT / DELETE | `/api/readings/:id` | Update / delete |
| GET | `/api/reports/daily\|month-to-date\|monthly?date=` | Reports |
| GET | `/api/stats?days=30` | 30-day summary |
| GET | `/api/analytics/metrics?days=30` | Full clinical metrics |
| GET | `/api/analytics/agp?days=30` | 24-hour AGP percentile bands |
| GET | `/api/analytics/insights?days=30` | Plain-language insights |
| GET | `/api/analytics/heatmap?days=90` | Daily calendar cells |
| GET | `/api/analytics/achievements` | Badges + streaks |
| GET / POST | `/api/events` | Treatments timeline |
| PUT / DELETE | `/api/events/:id` | Update / delete a treatment |
| GET | `/api/cgm` | Imported CGM entries |
| POST | `/api/cgm/import` | `{ source: 'csv', csv }` or `{ source: 'nightscout', url, token }` |
| DELETE | `/api/cgm` | Delete all CGM data |
| POST | `/api/meals/estimate` | `{ description }` → carb estimate |
| GET | `/api/export/json` | Full data export |
| GET | `/api/export/fhir` | FHIR R4 Bundle |
| POST | `/api/doctor/link` | Patient connects with `{ code }` |
| GET | `/api/doctor/links` | Patient's linked doctors |
| GET | `/api/doctor/patients` | Doctor's triage queue |
| GET | `/api/doctor/patients/:id/reports/:type?date=` | Patient report (audited) |
| GET / POST | `/api/doctor/patients/:id/notes` | Clinical notes |
| DELETE | `/api/doctor/patients/:id/notes/:noteId` | Delete a note |
| GET / POST | `/api/followers` | Caregiver links |
| DELETE | `/api/followers/:id` | Revoke a link |
| GET | `/api/follow/:token` | Public read-only snapshot |

## Clinical calculations

All implemented from the published standards, in `server/src/utils/stats.js`:

- **GMI** = 3.31 + 0.02392 × mean glucose mg/dl (Bergenstal et al., *Diabetes Care* 2018).
- **%CV** = SD / mean × 100, target ≤ 36% (International Consensus on Time in Range, 2019).
- **TIR buckets** – very low <54, low 54–69, in range 70–180, high 181–250, very high >250 mg/dl.
- **GRI** = 3.0×VLow + 2.4×Low + 1.6×VHigh + 0.8×High, capped at 100, zones A–E (Klonoff et al., *JDST* 2022).
- **AGP** – 5th/25th/50th/75th/95th percentile bands per hour of day (AGP report standard).
- **eA1c** = (mean + 46.7) / 28.7 (ADAG study).

Fingerstick readings have no clock time, so for the AGP each slot is assumed at a typical hour (07:00 / 09:00 / 14:00 / 20:00) – documented in the code.

## Validation rules

| Rule | Message |
| ---- | ------- |
| Value is required | "Please enter a glucose value." |
| Whole number 40–600 | "Value must be between 40 and 600 mg/dl." |
| One reading per slot per day | "You already have an After lunch reading for this date." |
| Maximum 4 readings per day | "You can add only 4 readings per day." |
| Date cannot be in the future | "Date cannot be in the future." |
| Notes ≤ 280 characters | "Notes must be 280 characters or fewer." |

## Tests

```bash
cd server && npm test    # 143 tests: validation, stats, clinical, imports, FHIR, live API
cd client && npm test    # 12 tests: reading form, insights, TIR bar, unit helpers
```

- Server unit tests cover the metrics formulas (GMI, GRI, percentiles, AGP, streaks), the CSV importer (Dexcom/Libre/generic, mmol conversion, dedupe), FHIR export, insights and achievements.
- API integration tests run against `TEST_DATABASE_URL` (skipped automatically when unset) and cover auth, ownership isolation, every validation message, CRUD, filters/pagination, CSV, reports, stats, analytics, events, CGM import (including a mocked Nightscout), followers, exports, meals, the doctor workspace, audit trail and account deletion.
- CI (`.github/workflows/ci.yml`) runs both suites plus the client build on every push/PR, with a PostgreSQL service container.

## Security & privacy

- bcrypt password hashing (cost 10); JWT bearer tokens; every query scoped to the authenticated user.
- Doctors can only read patients explicitly linked to them, and every view is written to an audit log the patient can see.
- Caregiver links are unguessable tokens, read-only, and revocable.
- Full self-service export and account deletion (GDPR-style data rights).
- Parameterized SQL everywhere; Helmet headers; origin-restricted CORS; auth rate limiting; 5 MB body cap.
- The Nightscout importer blocks non-HTTP(S) URLs and the cloud metadata IP; a production deployment should proxy user-supplied URLs through an allowlist (noted in the code).
- Secrets live in git-ignored `.env` files.

## How this compares with the landscape

Feature-level comparison against the leading products and open-source projects (public product pages, Dec 2026). It is a coverage map, not a code-quality benchmark – commercial apps have native apps, device partnerships and regulatory clearance that a project like this cannot replicate.

| Capability | Sweety | mySugr | Nightscout + xDrip | Tidepool | Levels |
| --- | --- | --- | --- | --- | --- |
| Manual glucose logging | ✅ 4 slots + notes | ✅ | ➖ via uploaders | ➖ via devices | ➖ app-first |
| CGM data | ✅ CSV + Nightscout import | ✅ Accu-Chek / Libre / Apple Health | ✅ real-time, many sensors | ✅ 85+ devices | ✅ Dexcom / Libre |
| AGP report | ✅ | ➖ basic reports (PRO) | ✅ | ✅ | ❌ |
| GMI / %CV / GRI / 5-range TIR | ✅ | ➖ estimated A1c | ✅ | ✅ | ❌ |
| Treatments (insulin / carbs / meds / exercise) | ✅ manual | ✅ | ✅ | ✅ from devices | ➖ meals |
| Meal carb AI | ➖ text estimate (optional LLM) | ➖ meal photos | ❌ | ❌ | ✅ AI food logging |
| Insights / coaching | ✅ rule-based + optional AI | ➖ PRO | ❌ | ➖ clinician | ✅ AI coach |
| Doctor sharing | ✅ code link + reports + notes + audit | ➖ clinic partners | ➖ follower | ✅ clinician platform | ❌ |
| Caregiver follow | ✅ read-only links | ❌ | ✅ real-time followers | ✅ sharing | ❌ |
| Alerts | ✅ in-app low/high flags | ✅ reminders | ✅ real alarms | ❌ | ❌ |
| Open / self-hosted | ✅ | ❌ | ✅ | ✅ (BSD-2) | ❌ |
| Data export | ✅ CSV, JSON, FHIR R4 | ➖ PDF / Excel (PRO) | ✅ many ways | ✅ API | ➖ limited |
| Installable mobile | ➖ PWA | ✅ native | ✅ native | ✅ native | ✅ native |
| Regulatory status | ❌ none (not a medical device) | ✅ CE-marked | ❌ DIY | ✅ FDA-cleared parts | ➖ wellness |
| Price | ✅ free / self-hosted | $5/mo PRO | free (DIY hosting ~$5/mo) | free for patients | $15/mo |

Coverage: it matches or exceeds the open-source DIY stack on analysis, matches the commercial logbook apps on logging and reports, and adds the doctor/caregiver loop. It does not have native mobile apps, real-time sensor integrations (partner APIs), validated AI nutrition models, or regulatory clearance.

## Efficiency

Measured on this machine (Windows, Node 25, PostgreSQL 16 + Redis 7 in Docker, API in Docker, demo data of ~100 readings + ~75 CGM entries). HTTP client overhead is ~10 ms per round trip, measured against `/api/health`.

| Endpoint | Average | Min | Max |
| --- | --- | --- | --- |
| `GET /api/health` (baseline) | 10.3 ms | 7.7 ms | 36.9 ms |
| `GET /api/reports/daily` (Redis warm) | 17.0 ms | 12.6 ms | 50.1 ms |
| `GET /api/analytics/metrics` (Redis warm) | 18.1 ms | 14.8 ms | 50.2 ms |
| `GET /api/analytics/agp` (Redis warm) | 29.1 ms | 14.5 ms | 138.5 ms |
| `GET /api/readings?date=` (database) | 25.8 ms | 18.2 ms | 79.8 ms |

Cache effect (single cold vs warm): daily report **23.7 ms → ~13 ms**; analytics metrics **51.6 ms → ~15 ms** (≈3×). The gap grows with data size – a CGM user adds ~288 points/day, and the analytics endpoints aggregate every point.

Frontend metrics: production build **~0.6 s**, initial JS **268 kB (85 kB gzip)**, charts split into a lazy **410 kB** chunk, and every page is lazy-loaded (History 4 kB, Profile 11 kB, Dashboard 77 kB). Server test suite: 143 tests in ~6 s with a local database. Client: 12 tests in ~5 s.

Why it stays efficient as data grows:

- Indexes on `(user_id, reading_date)` and `(user_id, recorded_at)`; all queries scoped by user.
- Redis caching keyed by a per-user version counter, so invalidation is one `INCR` on write – never a scan.
- Bulk CGM inserts in 200-row parameterized batches with `ON CONFLICT DO NOTHING` dedupe.
- Pagination and date filters on every list endpoint; JSON bodies capped at 5 MB.
- Rule-based analytics are pure functions (no external AI calls), so the dashboard is deterministic and fast; the optional LLM is only used for meal text.
- Database constraints (unique slot/day, value range) do the validation the app would otherwise re-check.

## Notes

### Assumptions

- **Dates are calendar dates.** "Today" is the server's local date for future-date checks and the browser's local date for the picker; a global deployment should use the user's timezone explicitly.
- **bcryptjs instead of native bcrypt** – same algorithm, no C++ toolchain needed.
- **Fingerstick readings have no timestamp**, so AGP folds them in at a typical hour per slot (documented).
- **Max 4 readings per day** is checked explicitly and implied by one-per-slot with 4 slots; the `UNIQUE` constraint is the final guard under concurrency.
- **Redis is optional**: without it, everything still works (no cache, no reminder worker).
- **Doctor access is patient-consented** via a doctor code; either side can disconnect.
- **CGM import from Nightscout** is the practical bridge to sensor data without manufacturer partnerships; Dexcom's public API is retrospective-only and Abbott has no open API.

### What I'd improve with more time

- Real-time CGM through the Dexcom partner API (needs a partnership), and a native mobile app (React Native/Expo) with push alerts.
- Apple Health / Google Health Connect import and write-back.
- Postgres partitioning or a time-series extension for CGM data; materialized daily summaries for very large accounts.
- More AI: post-meal response modelling, anomaly detection, clinician summaries (with evaluation).
- Full regulatory track: SaMD classification (EU MDR), HIPAA BAA / GDPR DPIA, ISO 13485 / IEC 62304, SOC 2.
- Clinic tenancy and billing (Stripe), plus FHIR server interoperability instead of file export.
- E2E tests (Playwright) on top of the unit/RTL layer.
