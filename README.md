<div align="center">

# 🌱 Thulir

### Community-powered waste reporting and collection coordination.

[![Live Demo](https://img.shields.io/badge/Live_Demo-Open_Thulir-236b48?style=for-the-badge)](https://thulir-psi.vercel.app/)

**Website:** <https://thulir-psi.vercel.app>

![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-Frontend-646cff?logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-API-111111?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-Local_Development-003b57?logo=sqlite&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Production_Runtime-4169e1?logo=postgresql&logoColor=white)

</div>

Thulir connects residents reporting waste with the people and teams responsible for reviewing and collecting it. The application brings report intake, location and status tracking, operational assignment, drop-off facility discovery, and reviewed community rewards into one role-based platform.

> **Demo and readiness:** The public demo is available at [thulir-psi.vercel.app](https://thulir-psi.vercel.app/). The repository contains a Render and Vercel deployment setup, but full hosted workflows have not been verified. Production administrator onboarding is blocked pending maintainer approval; private Blob storage and hosted end-to-end checks are also pending. See [DEPLOYMENT.md](DEPLOYMENT.md).

## What Thulir does

### Supported roles

| Role | Main capabilities |
| --- | --- |
| Citizen | Submit and track waste reports, find drop-off facilities, view confirmed rewards and manage leaderboard privacy. |
| Administrator | Review reports and evidence, manage priorities and dispatch, assign field work, oversee workforce and facilities, and review analytics and rewards. |
| Collector | Review assigned tasks, record collection progress and evidence, and report operational issues. |
| Organisation | Receive and respond to service requests and dispatches allowed by the organisation role. |

### Citizen experience

- Create waste reports with a description, category, photo, and selected location.
- Track report status and view report details.
- Find nearby facilities compatible with a report when verified facility data is available.
- View confirmed reward points, plant growth, achievements, and leaderboard settings.

### Operations and service coordination

- **Administrators** review reports and evidence, manage priorities and duplicates, verify or reject reports, assign collectors, dispatch work, and resolve or reopen reports.
- **Administrators** manage workers, teams, shifts, organisations, and facility records, and review operational analytics.
- **Collectors** view assigned work, verify assignment references, record collection progress and evidence, and report operational issues.
- **Organisations** respond to dispatches and organisation requests within their existing role permissions.
- Some facility and organisation records are demonstration data. They are not confirmed real-world partners or services.

### Growth and AR Companion

- Confirmed reward events drive points, plant progression, achievements, and leaderboard entries. Citizens can manage leaderboard privacy settings.
- The separate AR Companion includes image classification and a live camera vision prototype. Camera-derived disposal estimates remain pending review; camera output does not directly award points.
- English, Tamil, and Hindi are available in the main website and companion.

## Public demo experience

The demo identities below are public presentation accounts. They are **not production accounts** and are entered in the existing sign-in form; there are no separate demo sign-in buttons.

| Demo role | Email | Password |
| --- | --- | --- |
| Citizen | `citizen@demo.thulir` | `ThulirDemo123` |
| Administrator | `admin@demo.thulir` | `ThulirDemo123` |

### Citizen demo

The citizen demo opens the Thulir citizen dashboard with fictional reports, status summaries, reward points, plant progress, and achievements. It is intended for viewing those sample records; report submission and account-backed services are not enabled in this demo view.

### Administrator demo

The administrator demo opens a navigable workspace. Its sidebar includes Overview, Analytics, Reward Reviews, Reports, Report Map, Assignments, Workforce, Dispatch Queue, Facilities, Organisations, Admin Accounts, and Account. Its sample records are shared across sections, so report and assignment counts follow the same local dataset.

- Search and filter sample reports, open report details, change a report status, and assign a fictional collector.
- Review or reject fictional reward requests and view their review history.
- Inspect workforce, team coverage, facility capacity, organisation registry entries, analytics, and report locations on the demo map.
- The Account page includes **Reset Demo Data**, which restores the initial sample dataset.

Demo dashboard data and admin changes are stored in browser local storage and persist across refreshes. Signing out clears the demo session; resetting sample data is separate. Demo dashboards do not read or write real citizen records, production account records, or production workflow data. **Demo Mode** is labeled in the workspace so it is distinct from production behavior.

## Technology

| Layer | Technologies |
| --- | --- |
| Main website | React, Vite, Tailwind CSS, i18next, Lucide React |
| Maps and charts | Leaflet, React Leaflet, MapLibre GL, Recharts |
| API | Node.js, Express, cookie-based sessions |
| Local development data | SQLite with `better-sqlite3` |
| Production database path | PostgreSQL with `pg` and versioned migrations |
| Private media integration | Vercel Blob through the backend; provider setup is pending |
| AR Companion | Separate React and Vite application; browser-based vision and OCR integrations |
| Automated tests | Node.js built-in test runner |

## Architecture

The website and companion use the Express API for authenticated workflows. Locally, Vite proxies API requests to the backend. The backend uses SQLite for local development and requires PostgreSQL in production. Report media is served through backend authorization; production private Blob storage still needs provider configuration and hosted verification.

```mermaid
flowchart LR
    Citizen[Citizens, staff, and organisations] --> Web[React website<br/>Vercel project: frontend]
    Web -->|/api and session cookie| API[Express API<br/>Render project: backend]
    API --> Local[(SQLite in local development)]
    API --> Prod[(PostgreSQL in production)]
    API -. planned private media .-> Blob[Vercel Blob]
    Web -->|same-origin /ar path| AR[AR Companion<br/>Vercel project: companion]
    AR -->|relative /api requests| API
```

The companion is built from `companion/` and mounted at `/ar/` in the planned Vercel routing. Its production build uses `VITE_BASE_PATH=/ar/`; frontend rewrites route `/api` to Render and `/ar` to the companion project. Review [frontend/vercel.json](frontend/vercel.json), [companion/vercel.json](companion/vercel.json), and [render.yaml](render.yaml) when configuring provider projects.

### Deployment platforms

| Component | Platform / runtime | Repository configuration |
| --- | --- | --- |
| Main frontend | Vercel, React + Vite static build | `frontend/` and `frontend/vercel.json` |
| API backend | Render, Node.js + Express | `backend/` and the Render service template in `render.yaml` |
| Production database | PostgreSQL, accessed by the backend | `DATABASE_URL` and versioned migrations under `backend/src/db/postgresMigrations/` |
| Local development database | SQLite via `better-sqlite3` | Used by the backend when running locally without `DATABASE_URL` |

The live website URL is listed above. The checked-in Render and Vercel routing files still contain deployment setup that must be checked against provider projects. A live website address does not establish that every hosted API workflow is healthy or production-ready.

## Repository layout

```text
.
├── backend/
│   ├── src/                     Express API, database adapters, migrations, routes
│   ├── tests/                   Backend and integration tests
│   ├── .env.example             Local backend configuration template
│   └── package.json
├── frontend/
│   ├── src/                     Citizen, administrator, collector, and organisation UI
│   ├── .env.example             Frontend build configuration template
│   ├── vercel.json              Website API and /ar rewrites
│   └── package.json
├── companion/
│   ├── src/                     AR Companion application and tests
│   ├── public/                  Companion public assets
│   ├── vercel.json              Companion mounted-path rewrites
│   └── package.json
├── render.yaml                  Render backend service template
└── DEPLOYMENT.md                Deployment plan, environment, and readiness
```

## Run locally

Use Node.js 20 or newer. Install dependencies from each project's lockfile and run each service in its own terminal from the repository root.

### 1. Backend

```sh
cd backend
test -f .env || cp .env.example .env
npm ci
npm run dev
```

The local backend uses SQLite by default. Its development port is `5000`; uploads default to `backend/uploads`.

### 2. Main website

```sh
cd frontend
test -f .env || cp .env.example .env
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies `/api` and `/uploads` to the backend on port `5000`.

### 3. AR Companion

```sh
cd companion
npm ci
npm run dev
```

Open [http://localhost:5174](http://localhost:5174). The companion proxies `/api` to the local backend. Its development base path is `/`; `/ar/` is used for the mounted production build.

To check API health locally:

```sh
curl --fail http://localhost:5000/api/health
```

For camera access on a mobile device, use a secure context such as HTTPS. Localhost is suitable for same-device development.

## Environment configuration

Local templates are in `backend/.env.example` and `frontend/.env.example`. Copy them to untracked `.env` files and set values for your environment. Never put backend credentials in a `VITE_*` variable.

| Variable | Used by | Guidance |
| --- | --- | --- |
| `NODE_ENV` | Backend | Use `development` locally and `production` on Render. |
| `PORT` | Backend | Local default is `5000`; Render supplies the service port. |
| `DB_PATH` | Backend local development | SQLite path; example is `./data/ecotrack.db`. |
| `UPLOADS_DIR` | Backend local development | Local upload directory; example is `./uploads`. |
| `DATABASE_URL` | Backend production | Required PostgreSQL connection string. Set only in the Render backend environment. |
| `CORS_ORIGINS` | Backend | Comma-separated exact browser origins; no wildcard. |
| `SESSION_COOKIE_NAME` | Backend | Optional; defaults to `ecotrack_session`. |
| `SESSION_TTL_HOURS` | Backend | Optional; defaults to `24`. |
| `BLOB_READ_WRITE_TOKEN` | Backend | Private Blob token for backend media operations. Keep it as a backend secret. |
| `VITE_API_BASE_URL` | Main website | Leave empty when the Vercel same-origin `/api` rewrite is used. |
| `VITE_APP_NAME` | Main website | Optional display name; local example is `Thulir`. |
| `VITE_AR_COMPANION_URL` | Main website | Set to `/ar/` when the companion is mounted on the website origin. |
| `VITE_BASE_PATH` | AR Companion build | Set to `/ar/` for the mounted Vercel project. |

Production environment values are configured in provider dashboards. Use placeholders when preparing local notes or templates; never commit database URLs, Blob tokens, or other credentials. Render's `PORT` is provider-managed.

Render backend values follow this shape; replace every placeholder in the Render dashboard:

```dotenv
NODE_ENV=production
DATABASE_URL=postgresql://<DB_USER>:<DB_PASSWORD>@<DB_HOST>:<DB_PORT>/<DB_NAME>?sslmode=require
CORS_ORIGINS=https://<FRONTEND_HOST>
BLOB_READ_WRITE_TOKEN=<PRIVATE_BLOB_TOKEN>
```

For Vercel, set `VITE_AR_COMPANION_URL=/ar/` on the website and `VITE_BASE_PATH=/ar/` on the companion project. Leave `VITE_API_BASE_URL` empty when the same-origin `/api` rewrite is configured. Do not set `DATABASE_URL` or `BLOB_READ_WRITE_TOKEN` as frontend build variables.

## Deploy setup

The repository is organized for three provider projects:

1. **Render backend:** project root `backend`, build command `npm ci`, start command `npm start`, health path `/api/health`. Configure `NODE_ENV=production`, `DATABASE_URL`, `CORS_ORIGINS`, and the private `BLOB_READ_WRITE_TOKEN` in Render's environment.
2. **Vercel website:** project root `frontend`, build command `npm run build`, output directory `dist`. Keep `VITE_API_BASE_URL` empty for same-origin API routing and set `VITE_AR_COMPANION_URL=/ar/` when the companion route is configured.
3. **Vercel AR Companion:** project root `companion`, build command `npm run build`, output directory `dist`; set `VITE_BASE_PATH=/ar/`.

`frontend/vercel.json` contains the website's `/api` and `/ar` rewrite destinations. Confirm each destination against the actual provider hosts before building or launching. `render.yaml` is a service template and does not create a PostgreSQL database. No credentials belong in tracked configuration.

Production startup requires PostgreSQL and does not fall back to SQLite. Database migrations are versioned under `backend/src/db/postgresMigrations/`. The documented first-administrator workflow is not implemented for a fresh production database and is **blocked pending maintainer approval**. Do not use development seed accounts or default credentials in production. Real private Blob access, provider TLS, and hosted end-to-end behavior have not been verified. See [DEPLOYMENT.md](DEPLOYMENT.md) for the M4 sequence and detailed checks.

Production CORS and hosted cross-origin cookie behavior have not been verified; the configuration examples in this README are setup guidance, not confirmation that the production CORS issue is resolved. Keep demo mode separate from production workflows and never use the public demo credentials as production credentials.

After a backend is configured, check its health at:

```text
https://<RENDER_SERVICE_HOST>/api/health
```

The Vercel website's same-origin health route is `/api/health`.

## Tests and builds

Run commands from each project directory:

```sh
# backend/
npm test

# frontend/
node --test src/**/*.test.js
npm run build

# companion/
npm test
npm run build
```

The backend PostgreSQL integration tests require a disposable local PostgreSQL database. Set `THULIR_PG_TEST_URL` to that test database when running `npm test`; do not use a production database URL. Frontend and companion builds generate `dist/` directories, which are excluded from version control.
