# Thulir

**Report. Resolve. Renew.**

Thulir is a waste reporting, collection coordination and drop-off discovery platform for a Tamil Nadu demonstration. The application retains its existing SQLite data, API paths and authentication. Some demonstration organisation profiles are simulated and are not government bodies, NGOs or partners.

## Stack and structure

- Frontend: React, Vite, Tailwind CSS, Leaflet and OpenStreetMap
- Backend: Node.js, Express and SQLite (`better-sqlite3`)
- `frontend/`: citizen, admin, collector and organisation interfaces
- `backend/`: APIs, database migrations, seed scripts and tests

## Run locally

```bash
cd backend
cp .env.example .env
npm install
npm run seed:staff
npm run seed:organizations
npm run dev
```

In another terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

The backend listens on port 5000 and the Vite frontend on port 5173 by default. Run a production frontend build with `cd frontend && npm run build`.

## Drop-off site map demo

The public API only recommends sites with verified coordinates and confirmed public access. The current local database has no such site records, so normal mode correctly shows no public pins. Seed the separate, clearly unverified Tamil Nadu map examples with `cd backend && npm run seed:facilities:tn-demo`, then open **Drop-off Sites** and turn on **Hackathon demo mode**. This adds one approximate district-headquarters map point for each of Tamil Nadu's 38 districts. Demo rows remain excluded from normal mode and public recommendations.

## Demonstration accounts

The staff seed provisions an admin and collector. Defaults are `admin@ecotrack.local` / `AdminDemo123!` and `collector@ecotrack.local` / `CollectorDemo123!`; override them with the `STAFF_ADMIN_*` and `STAFF_COLLECTOR_*` environment variables. Existing email addresses are retained for compatibility. The public Admin Portal is `/#/admin` (local Vite: `http://localhost:5173/#/admin`).

For a fresh development administrator with your own credentials, use `npm run seed:admin` from `backend/` after setting `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD` (12+ characters), and optionally `ADMIN_SEED_NAME`. This development-only command refuses production mode and never overwrites an existing email. New Admin Portal registrations stay pending until an existing administrator approves them.

## Organisation registry

Admins manage municipality and NGO profiles in **Admin → Organisations**. Profiles contain district and ward coverage, service districts, accepted waste categories, hours, availability, map coordinates, verification and activation state. The registry map is interactive. Demo seed data covers Karur, Tiruchirappalli, Coimbatore, Chennai, Erode, Namakkal, Salem and Madurai; each simulated entry is marked as a demo and is not a real partner.

Organisation routes:

- `GET /api/admin/organizations` — list profiles (admin)
- `POST /api/admin/organizations` — create profile (admin)
- `PATCH /api/admin/organizations/:id` — update, verify or activate profile (admin)
- `GET /api/admin/reports/:id/recommendations` — jurisdiction-first municipality and category-compatible NGO recommendations (admin)
- `GET /api/organization/requests` and `PATCH /api/organization/requests/:id` — existing authorised organisation request workflow

Recommendation ranking prioritises configured GeoJSON boundaries, then explicit district/ward matches, then approximate distance. Reports currently store GPS and address but not structured district/ward fields; profiles without polygon boundaries may therefore receive an approximate radius recommendation until report location metadata or authoritative boundaries are configured.

## Environment

Backend `.env`: `PORT`, `APP_NAME` (default `Thulir`), `CORS_ORIGINS`, `DB_PATH`, session settings and optional staff seed values.

Frontend `.env`: `VITE_API_BASE_URL` (leave blank to use the Vite `/api` proxy) and `VITE_APP_NAME` (default `Thulir`).

## Data and workflow notes

The database uses additive migrations so existing report, assignment, collector and QR records are preserved. Public registration remains citizen-only. No external municipal or NGO dispatch integration is configured, and worker scheduling is not implemented.
