# Thulir

**Report. Resolve. Renew.**

Thulir is a citizen-engagement and waste-management platform for reporting waste, coordinating collection, finding suitable drop-off facilities, and tracking verified community rewards. Citizens can submit reports with photos and map locations; collectors and administrators use role-specific workspaces to review, assign, and progress those reports.

The project addresses a practical coordination gap: residents need a clear way to report waste, while collection teams need usable location and status information to act on reports. Thulir brings those workflows, operational reporting, and a server-reviewed rewards experience together in one web application. It is a local development and demonstration project; it is not currently production-deployable.

## Contents

- [Features](#features)
- [Workflows](#workflows)
- [Maps and location](#maps-and-location)
- [AR Companion](#ar-companion)
- [Growth and Rewards](#growth-and-rewards)
- [Operational analytics](#operational-analytics)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Repository structure](#repository-structure)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Tests and builds](#tests-and-builds)
- [Deployment readiness and limitations](#deployment-readiness-and-limitations)
- [Roadmap](#roadmap)
- [Screenshots](#screenshots)
- [Team](#team)

## Features

- Citizen registration and sign-in, waste reports with photos and coordinates, report status tracking, and nearby facility recommendations.
- Separate administrator, collector, and organisation workspaces with role-controlled operations.
- Admin report review, priority, assignment and dispatch workflows; workforce, team, shift, facility, and organisation management.
- Interactive report maps, a citizen location picker, and public drop-off site discovery.
- A separate camera companion with image classification and live waste/bin detection prototypes.
- Server-backed confirmed reward points, plant progression, achievements, pending claims, leaderboard settings, and weekly/all-time leaderboards.
- Operational analytics for report and collection lifecycles, category and zone filters, facility processing, and measured versus estimated quantities.
- English, Tamil, and Hindi interface translations in the website and companion.

Some organisation and facility records are explicitly marked as demonstration data. They do not represent real public services, partners, or confirmed drop-off locations.

## Workflows

### Citizen

1. Register or sign in as a citizen.
2. Submit a waste report with a category, description, photo, and selected map coordinates. Location can be chosen on the map, adjusted by dragging the marker, entered manually, or requested from the device when permission is granted.
3. Follow the report through the status shown in My Reports and the report detail view.
4. Review nearby compatible facilities when verified public facility data is available.
5. View confirmed points, plant stage, achievements, pending claims, and leaderboard settings in Growth & Rewards.

### Collector

1. Sign in with an assigned collector account.
2. Review assigned tasks and their report locations.
3. Verify the assignment reference, start collection, and submit collection evidence or report an operational issue through the permitted workflow.
4. Track the task’s current status. Final report and reward outcomes remain subject to the configured server-side workflow and review.

### Administrator

1. Sign in through the Admin Portal.
2. Review citizen reports, inspect their stored locations and evidence, and apply permitted verification, rejection, priority, assignment, and resolution actions.
3. Manage workers, teams, shifts, dispatches, organisations, and facility records.
4. Review pending camera-derived reward estimates and confirm, reject, or correct them through the reward review workflow.
5. Use operational dashboards, map layers, lifecycle analytics, and facility processing summaries.

Public registration grants the citizen role only. Admin and collector accounts are provisioned through local development seed commands or administrator-controlled workflows; no credentials are published in this README.

## Maps and location

The application uses the coordinates stored with each report; invalid or missing coordinates are not replaced with a fabricated report location. Citizens can select a point on the report form, enter coordinates manually, or use browser geolocation. Geolocation requires browser permission and may be unavailable or time out.

The administrator intelligence map uses **MapLibre GL JS** with the public **OpenFreeMap** Positron and Dark style endpoints. Leaflet maps, including location picking and facility views, use the public **OpenStreetMap raster tile** endpoint. No paid map service or application map token is configured. Map tile availability depends on the external public tile services and their usage policies.

## AR Companion

The AR Companion is a separate React/Vite project, not a directory in this repository. In the current development workspace its checkout is at `/home/arch/tulidar/companion`; that path is machine-specific. The companion has a root launch route at `http://localhost:5174/` and proxies `/api` requests to the Thulir backend on port `5000`.

The companion includes a still-image CLIP classification flow and a live camera prototype using Grounding DINO object detection and English bin-label OCR. Model downloads and inference run in the browser. Results are suggestions: model scores are not calibrated confidence values, bin labels in Tamil and Hindi are not currently recognized, and real-world detection accuracy has not been validated.

A camera observation can submit a **pending estimate** when a citizen session is present. Camera detection does not prove successful disposal and does not directly award points. Points and plant progression come from backend-confirmed reward events after the configured review workflow. Local-only companion demo state is distinct from server-confirmed rewards. The companion does not upload sampled camera frames; on mobile devices, camera access requires a secure context such as HTTPS (localhost is allowed by browsers for development).

## Growth and Rewards

The rewards page uses backend data for confirmed points, plant stage and progress, achievements, reward activity, pending claims, leaderboard entries, and privacy settings. The five displayed plant stages are Seed, Sprout, Young Plant, Mature Plant, and Bloom. Progress is based on the configured server reward progression and confirmed activity.

Camera estimates stay pending until reviewed. Rejected or pending events do not count as confirmed points or plant growth. The leaderboard supports weekly and all-time views and respects the citizen’s opt-out setting. Any local companion demo progress is labelled separately and is not an account reward balance.

## Operational analytics

Administrators can filter operational analytics by date range, zone, category, and demo-record inclusion. The analytics distinguish report and collection lifecycle counts, citizen-entered estimated quantities, facility-received measured quantities, and facility-processed measured quantities. Missing measured weights remain unavailable rather than being presented as measured data. Analytics and staff actions require their existing authenticated roles.

## Technology stack

| Area | Technology |
| --- | --- |
| Main web app | React, Vite, Tailwind CSS, custom hash-based navigation, i18next |
| Maps and charts | MapLibre GL JS, React Leaflet/Leaflet, Recharts, OpenFreeMap styles, OpenStreetMap raster tiles |
| API | Node.js, Express, cookie-based sessions |
| Local database | SQLite via `better-sqlite3`, with additive migrations |
| Image and upload support | Multer; local development uploads; optional private Vercel Blob integration is present but not configured by this repository |
| AR Companion | Separate React/Vite app; Transformers.js CLIP and Grounding DINO plus Tesseract.js loaded from public CDNs |
| Tests | Node.js built-in test runner (`node --test`) |

## Architecture

```mermaid
flowchart LR
  Citizen[Citizen browser] --> Web[Thulir React web app]
  Staff[Admin and collector browsers] --> Web
  Web -->|JSON API and session cookie| API[Express API]
  Web -->|MapLibre styles| OFM[OpenFreeMap]
  Web -->|Leaflet raster tiles| OSM[OpenStreetMap tiles]
  Web -->|same-host dev link or configured same-origin path| Companion[Separate AR Companion]
  Companion -->|/api requests and citizen session| API
  Companion -->|model and OCR downloads| CDN[Public model CDNs]
  API --> DB[(Local SQLite database)]
  API --> Uploads[Local uploads directory]
  Admin[Administrator review] -->|confirm, reject, or correct pending estimate| API
```

In local development, Vite proxies website API and upload requests to `http://localhost:5000`. The companion has its own Vite proxy to the same API. The companion launch in a production website is intentionally limited to a configured **same-origin** path so the existing citizen session can be used; cross-origin identity bridging is not implemented.

## Repository structure

```text
.
├── README.md
├── DEPLOYMENT.md
├── backend/
│   ├── src/                 # Express API, controllers, routes, database and migrations
│   ├── tests/               # API and domain integration tests
│   ├── .env.example
│   └── package.json
└── frontend/
    ├── src/                 # Citizen, admin, collector and organisation interfaces
    ├── .env.example
    ├── vite.config.js
    └── package.json
```

The AR Companion source is maintained separately from this repository. Its package scripts and local port are documented below; obtain its checkout separately before starting it.

## Local setup

Use three terminals from the repository root. These commands use the package scripts currently defined in each project. Keep any existing `.env` file and database; only copy the examples when a local `.env` does not already exist.

### 1. Backend — port 5000

```sh
cd backend
test -f .env || cp .env.example .env
npm install
npm run dev
```

The default backend database is `backend/data/ecotrack.db`; uploads default to `backend/uploads`. The API health endpoint is `http://localhost:5000/api/health`.

### 2. Frontend — port 5173

```sh
cd frontend
test -f .env || cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`. By default the frontend uses relative `/api` and `/uploads` paths, which Vite proxies to port `5000`.

### 3. AR Companion — port 5174

The companion must be checked out separately. Replace the directory below with the path to that checkout; the local workspace used for the latest QA had it at `/home/arch/tulidar/companion`.

```sh
cd /path/to/companion-project
npm install
npm run dev
```

Open `http://localhost:5174/`. Its Vite server proxies `/api` to `http://localhost:5000`. Camera access on a phone requires HTTPS; plain HTTP on `localhost` is only suitable for local development on the same device.

### Optional local seed data

The backend has seed scripts for staff, facilities, organisations, workforce, and demo facilities. Seed commands can modify the selected database; use only a disposable local database. `npm run seed:staff` upserts administrator and collector accounts and requires locally configured credentials for safe use. `npm run seed:admin` creates a development admin only when `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` (at least 12 characters) are provided, and refuses to overwrite an existing email. No seed command is required for the services to start.

## Environment variables

Copying each `.env.example` provides development defaults. Do not commit `.env` files or put private credentials in frontend variables.

| Project | Variable | Purpose / local default |
| --- | --- | --- |
| Backend | `NODE_ENV` | `development`; production startup is currently blocked (see below). |
| Backend | `PORT` | API port; default `5000`. |
| Backend | `APP_NAME` | Display name; `.env.example` sets `Thulir`. |
| Backend | `CORS_ORIGINS` | Explicit allowed browser origins; example includes local frontend origins. |
| Backend | `FRONTEND_ORIGIN` | Optional frontend origin used by server configuration; unset in the example. |
| Backend | `DB_PATH` | SQLite file; example uses `./data/ecotrack.db`. |
| Backend | `DATABASE_URL` | Reserved for a future PostgreSQL runtime adapter; currently unused by the database runtime. |
| Backend | `UPLOADS_DIR` | Local upload directory; example uses `./uploads`. |
| Backend | `SESSION_COOKIE_NAME`, `SESSION_TTL_HOURS` | Session cookie name and session lifetime. |
| Backend | `BLOB_STORE_ID`, `BLOB_READ_WRITE_TOKEN` | Optional private Blob integration values; no production Blob store is configured here. |
| Backend | `VERCEL_OIDC_TOKEN` | Injected by Vercel when the optional Blob integration is configured; do not set or publish a token in the README. |
| Backend | `IMAGE_AUTHENTICITY_PROVIDER_MODULE`, `IMAGE_AUTHENTICITY_TIMEOUT_MS` | Optional backend-only image review adapter module and timeout. No provider is configured by default. |
| Backend | `STAFF_ADMIN_*`, `STAFF_COLLECTOR_*` | Optional local staff seed overrides. Set your own values before running `seed:staff`. |
| Backend | `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD`, `ADMIN_SEED_NAME` | Optional development administrator seed values; the password must be at least 12 characters. |
| Backend | `THULIR_DEMO_PASSWORD` | Optional password used by demonstration seed scripts. Set only for disposable local data. |
| Backend | `WORKLOAD_MODERATE_THRESHOLD`, `WORKLOAD_NEAR_CAPACITY_THRESHOLD` | Optional workforce load thresholds; defaults are `0.4` and `0.8`. |
| Frontend | `VITE_API_BASE_URL` | Empty for the local Vite proxy, or an API origin for a separately configured build. |
| Frontend | `VITE_APP_NAME` | Frontend display name; defaults to `Thulir`. |
| Frontend | `VITE_AR_COMPANION_URL` | Optional same-origin path serving the companion build. Empty in the example; development falls back to port `5174`. |
| Companion | — | No `.env` variables are defined; its Vite config uses port `5174` and proxies `/api` to port `5000`. |

**Workspace configuration note:** the `backend/.env.example` sets `APP_NAME=Thulir`, but the existing local, untracked `backend/.env` in the workspace used during QA sets `APP_NAME=EcoTrack`. The API health response therefore showed `EcoTrack` on the pre-existing port-5000 process. Set the local value to `Thulir` if that is the intended development display name; this README update does not change local configuration.

## Tests and builds

Run commands from each project directory:

```sh
# frontend/
node --test src/**/*.test.js
npm run build

# backend/
node --test tests/*.test.js
# The backend package does not define a build script.

# separate companion checkout
npm test
npm run build
```

The most recent QA run before this documentation update reported **14 frontend tests, 51 backend tests, and 4 companion tests passed**. Frontend and companion production builds also passed. The frontend build emitted Vite chunk-size warnings for the MapLibre and analytics bundles. `git diff --check` passed during that QA run; it is rerun after this README edit.

Automated tests do not replace end-to-end browser testing. In the latest QA run, browser access was unavailable. Browser rendering, camera permission flows, physical camera classification, GPS permission/timeouts, real map tile loading, and responsive layouts therefore remain **unverified**.

## Deployment readiness and limitations

**Thulir is not ready for production deployment.** The current backend explicitly prevents startup with `NODE_ENV=production` because it still uses synchronous SQLite queries and has no PostgreSQL runtime adapter. Although `pg` is listed as a dependency and `DATABASE_URL` is present in the example, a PostgreSQL runtime adapter is not implemented.

Other deployment gaps:

- No production database, persistent upload storage, or private Blob store has been configured or verified.
- The AR Companion has no verified production hosting. A deployment must serve it from a configured same-origin path using `VITE_AR_COMPANION_URL`; cross-origin session/identity integration is not implemented.
- The companion downloads sizeable vision models and OCR code from public CDNs. Camera results are advisory, OCR supports English bin labels only, and real-world model quality has not been validated.
- Map tiles depend on public OpenFreeMap and OpenStreetMap services; no service-level availability guarantee is configured by this project.
- There is no external municipal or NGO dispatch integration. Demonstration organisations and district map examples are simulated and must not be treated as verified real-world services.
- End-to-end visual, device camera, GPS, keyboard, and responsive browser QA remains outstanding.

No deployed URL is claimed here.

## Roadmap

- Implement and test a PostgreSQL runtime adapter and production-safe persistent data/upload storage.
- Configure and verify same-origin companion hosting and authenticated return navigation.
- Run end-to-end browser tests across roles, workflows, mobile/tablet/desktop sizes, and English/Tamil/Hindi.
- Validate camera classification and OCR with representative local waste and bin-label samples, while keeping server review authoritative.
- Add approved screenshots and final team details once supplied.

## Screenshots

Screenshots were not available in the inspected project files. Replace these placeholders with reviewed captures before presenting the README externally.

- `[Screenshot placeholder: citizen dashboard and report form]`
- `[Screenshot placeholder: admin map and operational analytics]`
- `[Screenshot placeholder: Growth & Rewards and AR Companion]`

## Team

Team names and contributions were not provided in the project materials inspected for this README. Add confirmed details here; no names or roles have been inferred.

| Name | Confirmed role or contribution |
| --- | --- |
| `[Add team member]` | `[Add confirmed contribution]` |
