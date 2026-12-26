# Thulir deployment preparation

## Readiness

**NOT READY for production deployment.** Local production startup requires a PostgreSQL `DATABASE_URL`, rejects malformed PostgreSQL URLs with a sanitized configuration error, and does not fall back to SQLite. No cloud resources have been provisioned and no deployment has been performed.

The Render and Vercel files in this repository are templates. Replace their marked host and service-name placeholders only after the corresponding projects exist. Production administrator onboarding is **BLOCKED pending maintainer approval** of a secure first-admin procedure. The companion source is included at `companion/`; its original directory at `/home/arch/tulidar/companion` remains separate and untouched. Real Blob, provider TLS, same-origin cookie, and hosted end-to-end behavior remain unverified.

## Verified local state

The async PostgreSQL helper is used by request-path controllers, middleware, services, and workforce helpers. A search for `.prepare(` in `backend/src/controllers`, `backend/src/middleware`, `backend/src/services`, and `backend/src/utils` returns no results. Remaining synchronous SQLite usage is limited to the local SQLite adapter and migration/startup path, SQLite-only seed scripts, and the read-only importer source connection. Those are not used by production API requests.

PostgreSQL migrations are versioned under `backend/src/db/postgresMigrations/` and run before the server listens. SQLite remains the local default when `DATABASE_URL` is absent outside production. Production requires PostgreSQL and never falls back to SQLite. The importer opens its source read-only, applies IDs and relationships in dependency order, maps local image paths to private Blob URLs, checks row counts, and uses conflict-safe inserts.

Latest local verification on 2026-12-26:

| Check | Result |
| --- | --- |
| Backend SQLite workflow suite | **56 passed, 0 failed, 0 skipped** |
| PostgreSQL integration suite | **5 passed, 0 failed**; disposable database startup, schema, HTTP workflows, media auth/streaming, missing object, and provider failure |
| Disposable SQLite import rehearsal | **Passed**; 25 tables / 187 rows, IDs and foreign-key relationships matched, all 20 image references mapped |
| Frontend tests and production build | **14 passed**; build passed with existing large application and MapLibre chunk warnings |
| AR Companion tests and production build | **4 passed**; build passed with `/ar/` base path |
| Production startup configuration | **Passed**; valid disposable PostgreSQL, missing `DATABASE_URL`, malformed URL with sentinel-secret redaction |
| `git diff --check` | **Passed** |
| Hosted provider, real Blob, browser/camera/GPS, and cross-domain cookie checks | **Not performed** |

The PostgreSQL HTTP integration test covers authentication and admin approval, citizen report creation/read and lifecycle, image review, duplicate intelligence, priorities, admin dashboard, collectors, workforce teams/workers/shifts/schedules, dispatch and acceptance, collector verification/start/proof/recollection, organizations and organization requests, facility management/receipt/processing/retry/history, rewards and leaderboard privacy, analytics, health, and private-media authorization with a mock store. Existing SQLite tests additionally cover workflow failure paths such as team availability, shift conflicts, leave, collector issue reporting, disputes, and rejection. This does not validate a hosted PostgreSQL provider or every possible browser interaction.

Run checks from a disposable local PostgreSQL cluster with:

```sh
cd backend
THULIR_PG_TEST_URL='postgresql://USER:PASSWORD@127.0.0.1:5432/TEST_DATABASE' npm test
```

The PostgreSQL tests create isolated schemas and one temporary database, then remove only those test resources. Do not use a production URL for `THULIR_PG_TEST_URL`.

## Runtime and environment

Backend scripts are defined in `backend/package.json`. Node 20 or newer is recommended for the current dependency set.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Use `production` on Render; local defaults to development |
| `PORT` | HTTP port; Render supplies this automatically |
| `DATABASE_URL` | PostgreSQL connection string; required in production |
| `CORS_ORIGINS` | Exact browser origins, comma separated; no wildcard |
| `SESSION_COOKIE_NAME` | Optional; defaults to `ecotrack_session` |
| `SESSION_TTL_HOURS` | Optional; defaults to 24 |
| `BLOB_READ_WRITE_TOKEN` | Required on the planned Render backend for private Blob uploads, reads, and the one-time upload migration; configure as a secret and never expose to browser variables |
| `BLOB_STORE_ID` | Only needed if the backend itself runs on Vercel and uses Vercel OIDC; it is not needed for the planned Render backend when a private Blob token is configured |
| `FRONTEND_ORIGIN` | Optional frontend origin used by companion integration/configuration |
| `VITE_API_BASE_URL` | Optional frontend API base; leave unset when the Vercel website has a same-origin `/api/*` rewrite to Render |
| `VITE_APP_NAME` | Optional frontend brand label |
| `VITE_AR_COMPANION_URL` | Optional same-origin companion path, expected to be `/ar/` after proxy setup |
| `VITE_BASE_PATH` | Companion build setting; set to `/ar/` so built asset URLs use the mounted path |

The checked-in `render.yaml` marks `DATABASE_URL`, `CORS_ORIGINS`, and `BLOB_READ_WRITE_TOKEN` as dashboard-supplied values (`sync: false`). Do not put their values in YAML. The Render web service also sets `NODE_ENV=production`; Render supplies `PORT`. Set the PostgreSQL provider’s internal connection URL for the Render backend and use its required TLS mode. Set `CORS_ORIGINS` to the exact public frontend origin. `BLOB_READ_WRITE_TOKEN` is a private Blob read/write token stored only in Render’s backend environment. No Blob token or database credential belongs in a Vercel `VITE_*` variable.

`frontend/vercel.json` contains clearly marked `REPLACE_WITH_RENDER_SERVICE_HOST` and `REPLACE_WITH_COMPANION_PROJECT_HOST` destinations. Replace them with the real hostnames before a Vercel build/deployment. Set the main frontend’s `VITE_AR_COMPANION_URL=/ar/` and leave `VITE_API_BASE_URL` blank so browser requests use the same-origin rewrites. The companion project must build with `VITE_BASE_PATH=/ar/`; its Vercel rewrites strip `/ar` for static-file lookup while allowing the companion host’s root preview to work. Do not configure public browser access to private Blob URLs.

For the planned Render service, set `NODE_ENV=production`, `DATABASE_URL`, exact `CORS_ORIGINS`, and `BLOB_READ_WRITE_TOKEN`. Render supplies `PORT`. `BLOB_STORE_ID` and `VERCEL_OIDC_TOKEN` are not Render configuration. For the Vercel-hosted website, do not set a Blob token or database URL in any `VITE_*` variable. The separate upload migration command needs the same private Blob token only in its trusted one-time process environment.

Do not put `DATABASE_URL`, Blob tokens, or other credentials in any `VITE_*` variable. Keep `.env` files out of Git.

## Local startup

Start PostgreSQL locally if you want to exercise the PostgreSQL mode; otherwise the backend uses the existing SQLite development database.

```sh
# Terminal 1: backend, default port 5000
cd backend
npm install
npm run dev

# Terminal 2: main website, default port 5173
cd frontend
npm install
npm run dev

# Terminal 3: companion, default port 5174
cd companion
npm install
npm run dev
```

For PostgreSQL locally, set `DATABASE_URL` in the backend environment before starting. The backend applies migrations on startup. The companion Vite server proxies `/api` to `http://localhost:5000`. Camera access on mobile requires a secure context such as HTTPS.

## Database migration and existing data

Apply versioned migrations as an explicit operation:

```sh
cd backend
DATABASE_URL='postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require' npm run db:migrate:postgres
```

To move a local SQLite database, first map uploads into a private Blob store from a trusted machine, then import into a migrated PostgreSQL target:

```sh
cd backend
BLOB_READ_WRITE_TOKEN='PRIVATE_STORE_TOKEN' npm run storage:migrate-uploads -- --out=/secure/path/uploads-blob-map.json
DATABASE_URL='postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require' npm run db:import:sqlite -- --sqlite=./data/ecotrack.db --mapping=/secure/path/uploads-blob-map.json
```

Use a new target or a verified backup. The source SQLite file and local uploads are not modified by these commands. The importer intentionally fails if image references lack valid private Blob mappings or if final row counts differ.

## Hosting layout

The planned architecture is a Vercel website and companion behind a same-origin website host, a Render Express service, Render PostgreSQL, and private Vercel Blob storage. This is a plan, not an existing deployment.

The repository now contains the full build source for each application. The companion files were copied from `/home/arch/tulidar/companion`; that source directory was not moved or modified. Generated output and dependencies are ignored.

```text
ecotrack/
├── backend/       Render service root; API, migrations, tests, package lock
├── frontend/      Vercel website root; React/Vite source and public assets
├── companion/     Vercel AR project root; React/Vite source, public assets, tests
├── render.yaml    Render backend service template
└── DEPLOYMENT.md  Environment, readiness, and M4 runbook
```

Create separate provider projects from this repository: Render uses `backend`, Vercel website uses `frontend`, and Vercel AR Companion uses `companion`. The deployment destinations in `frontend/vercel.json` stay explicit placeholders until the Render service and companion Vercel project have real hostnames. The companion build must set `VITE_BASE_PATH=/ar/`; its generated HTML references `/ar/assets/...`, and the frontend rewrite forwards those paths to the companion project’s root assets.

| Component | Project root | Build | Runtime / output |
| --- | --- | --- | --- |
| Backend on Render | `backend` | `npm install` | `npm start`, health check `/api/health` |
| PostgreSQL on Render | Managed database | `npm run db:migrate:postgres` as a controlled release step | Use private/internal URL and provider TLS settings |
| Website on Vercel | `frontend` | `npm run build` | Vite `dist` |
| AR Companion on Vercel | `companion` | `npm run build` with `VITE_BASE_PATH=/ar/` | Vite `dist`; `vercel.json` supplies mounted-path rewrites and SPA fallback |
| Private image store | Vercel Blob private store | Not part of frontend build | Backend-only authenticated reads |

`/api/health` reports database connectivity and schema readiness. `render.yaml` prepares a Render Node web service rooted at `backend` with `npm ci`, `npm start`, and `/api/health`; it does not define or create a PostgreSQL resource. `frontend/vercel.json` routes `/api` and `/api/*` to the Render placeholder and `/ar` plus `/ar/*` to the companion placeholder before the SPA fallback. The companion project's `vercel.json` rewrites its mounted `/ar` paths to its built root files. The backend `vercel.json` describes Express on Vercel and is not used by the documented Render deployment. Project roots, domains, database names, and provider URLs remain manual configuration.

### Authentication and companion routing

The current session cookie is `HttpOnly`, host-only, `SameSite=Lax`, and `Secure` in production. A direct browser call from a Vercel website domain to an unrelated Render domain is not assumed to work with that cookie. Prefer routing `/api/*` through the website origin to Render, so the browser sees the cookie on its website host. Set `CORS_ORIGINS` to the exact website origin for any cross-origin requests that remain.

The companion calls relative `/api` paths with credentials and has no separate identity bridge. Keep it at the same-origin path `https://<FRONTEND_HOST>/ar/`. The frontend rewrite strips `/ar` when forwarding to the companion project; the companion build uses `VITE_BASE_PATH=/ar/`, and its Vercel config maps `/ar/assets/*` to its built `/assets/*`. This keeps JS/CSS requests on the frontend origin and the browser session cookie available to companion API calls through the frontend’s `/api` rewrite. Replace placeholders with actual Render and companion deployment hostnames. Do not point `VITE_AR_COMPANION_URL` at a separate Vercel hostname unless an authenticated identity bridge is implemented and reviewed.

## Private storage verification

The API still authorizes a report owner, assigned collector, organization, or admin before reading a mapped private Blob object. PostgreSQL HTTP tests cover denial, authorized streaming, and missing-object behavior with a test adapter. They do **not** call Vercel Blob. Before production, create a private store, configure backend-only access, upload a non-sensitive preview object, verify authorized and unauthorized requests through the deployed backend, and confirm the token is absent from frontend bundles and browser requests. No storage account has been created here.

## Administrator creation and blocker

`npm run seed:admin` runs `backend/src/db/seedAdmin.js`. It requires `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` (12 characters minimum), optionally `ADMIN_SEED_NAME`, refuses `NODE_ENV=production`, and calls the SQLite initializer. It is development-only and cannot create the first administrator in a fresh PostgreSQL production database.

`npm run seed:staff` runs the SQLite initializer and contains development defaults for both admin and collector accounts. In production, SQLite initialization is disabled, so this command does not seed PostgreSQL. Do not use it to bootstrap a hosted administrator or copy its defaults into Render. Citizen/admin request endpoints do not provide a public first-admin path. **PRODUCTION ADMINISTRATOR ONBOARDING IS BLOCKED pending maintainer approval.** Before launch, the maintainer must approve a secure, one-time bootstrap procedure, its operator and audit trail, how the initial credential is delivered/rotated, and how bootstrap access is disabled afterward. This requires a separately approved implementation plan. Until then, do not create production admin accounts with development seeds, defaults, direct unaudited database edits, or an auth bypass. Authentication and authorization behavior is unchanged by this preparation.

## Exact manual steps for M4

No provider resources or projects are assumed to exist. M4 should do these steps only after reviewing provider costs and receiving the required access:

1. **Prepare source and approve onboarding.** Use this repository as the versioned source. The project roots are `backend` (Render), `frontend` (Vercel website), and `companion` (Vercel AR Companion). Review the copied companion snapshot and keep its original external directory untouched. Before any hosted role verification or launch, the maintainer must approve a first-admin procedure and authorize its separate implementation; this is a launch blocker.
2. **Create Render PostgreSQL.** Create a non-production preview database first. Copy its internal PostgreSQL URL into Render’s secret `DATABASE_URL` field; do not place it in a repo or frontend variable. Confirm TLS and provider connectivity.
3. **Create the Render backend service from `render.yaml`.** Replace `thulir-backend-replace-me` with a unique service name. Set `NODE_ENV=production`, `DATABASE_URL`, `CORS_ORIGINS=https://<FRONTEND_HOST>`, and a private `BLOB_READ_WRITE_TOKEN` in the Render dashboard. Keep `PORT` provider-managed. Verify startup and `/api/health` before connecting the website.
4. **Create private Vercel Blob storage.** Generate a private read/write token for the selected store and save it only as the Render backend secret. From a trusted migration workstation, set the same token in the one-time process environment, run `npm run storage:migrate-uploads`, protect the generated mapping file, and verify its local upload refs. Do not store the token or mapping in the repository. Preview the private store with a non-sensitive object and confirm authenticated access through the backend.
5. **Migrate database data if required.** Preserve an untouched source backup and uploads. Against the preview PostgreSQL target, run `npm run db:migrate:postgres`, then `npm run db:import:sqlite -- --sqlite=<SOURCE_COPY> --mapping=<SECURE_MAPPING_FILE>`. Reconcile counts, IDs, relationships, and media references. Do not run the importer against an unverified or production target for the first rehearsal.
6. **Create the Vercel frontend project.** Set root directory `frontend`, build command `npm run build`, and output `dist`. Replace the Render and companion host placeholders in `frontend/vercel.json`; set `VITE_AR_COMPANION_URL=/ar/`, leave `VITE_API_BASE_URL` unset, and confirm `CORS_ORIGINS` exactly matches the frontend origin.
7. **Create the Vercel Companion project.** Select this same repository with root directory `companion`, command `npm run build`, output `dist`, and `VITE_BASE_PATH=/ar/`. Keep the companion rewrite config. Verify JS, CSS, icons, and in-app API requests all resolve through the frontend `/ar` and `/api` routes.
8. **Resolve first-admin setup before role checks.** Do not invoke either seed command in production. This step cannot proceed until the maintainer approves the procedure and a separately authorized implementation is reviewed. Then create the initial administrator without a reusable default credential and remove/disable bootstrap access as the approved procedure specifies.
9. **Run hosted preview checks.** Verify Render health and migrations, registration/login/logout, citizen report create/list/detail and private image access, other-user media denial, admin and organization workflows, collector assignment, rewards, companion session continuity, refresh/deep links under `/ar`, mobile layout, browser permissions, and camera/GPS behavior. Check browser requests and built assets to confirm no server secrets are exposed. Record results before any production planning.

## Rollback

Keep a provider-supported PostgreSQL backup and the untouched SQLite source and local upload files until reconciliation is complete. Roll application services back to the previous compatible revisions while keeping the database schema at its current version unless backward compatibility has been confirmed. Do not rerun the importer as a rollback; it does not reverse changes. Restore a database backup only under an approved recovery procedure after writes stop. Reconcile media separately.

## Remaining manual checks

- Review template placeholders and set up Render/Vercel projects/domains only during M4 after cost review.
- Create the Render PostgreSQL resource and configure a private backend `DATABASE_URL`.
- Create private Vercel Blob storage and configure backend-only access.
- Obtain maintainer approval for the production first-admin onboarding procedure and its implementation plan; currently blocked.
- Create both Vercel projects from the versioned repository and verify `/ar` asset-path rewriting with `VITE_BASE_PATH=/ar/`.
- Verify Render PostgreSQL TLS, migrations, backups, restore, health checks, cookies, and hosted role workflows.
- Run real browser camera, GPS, permission-denied, responsive, Tamil/Hindi, and role-specific end-to-end checks.
- Review the large frontend/MapLibre build chunks and confirm acceptable production loading on target devices.

No services were deployed, no remote Git action was performed, and no cloud credentials were used.
