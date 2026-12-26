# Thulir deployment preparation

## Readiness

**NOT READY for production deployment.** The PostgreSQL request path is implemented and passed the local SQLite and PostgreSQL suites. Production startup now uses PostgreSQL when `DATABASE_URL` is set, and fails closed when it is missing or invalid. No services have been provisioned and no deployment has been performed.

Remaining blockers are outside the validated local code path: no Render/Vercel projects or domains exist, private Blob access has only been tested with a mock reader, the production administrator bootstrap is not defined, and authenticated companion access still requires a same-origin route through the website. Cross-provider cookie and TLS behavior must be tested on the selected preview domains.

## Verified local state

The async PostgreSQL helper is used by request-path controllers, middleware, services, and workforce helpers. A search for `.prepare(` in `backend/src/controllers`, `backend/src/middleware`, `backend/src/services`, and `backend/src/utils` returns no results. Remaining synchronous SQLite usage is limited to the local SQLite adapter and migration/startup path, SQLite-only seed scripts, and the read-only importer source connection. Those are not used by production API requests.

PostgreSQL migrations are versioned under `backend/src/db/postgresMigrations/` and run before the server listens. SQLite remains the local default when `DATABASE_URL` is absent outside production. Production requires PostgreSQL and never falls back to SQLite. The SQLite importer opens its source read-only, applies IDs and relationships in dependency order, maps local image paths to private Blob URLs, checks row counts, and uses conflict-safe inserts.

Latest verification on 2026-12-25:

| Check | Result |
| --- | --- |
| Backend SQLite + PostgreSQL suite | **56 passed, 0 failed, 0 skipped** |
| PostgreSQL adapter / HTTP / startup tests | **5 passed, 0 failed**; includes isolated schema migration, broad role/workflow HTTP coverage, missing/invalid configuration rejection, and production initialization against a disposable PostgreSQL database |
| Frontend production build | **Passed**; Vite warns that the application and MapLibre chunks exceed 500 kB minified |
| AR Companion tests | **22 passed, 0 failed, 0 skipped** |
| AR Companion production build | **Passed** |
| JavaScript syntax checks for converted controllers, helpers, adapter, and integration tests | **Passed** |
| `git diff --check` | **Passed** |
| Real browser, camera, GPS, provider database, and private Blob checks | **Not performed** |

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
cd /home/arch/tulidar/companion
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

| Component | Project root | Build | Runtime / output |
| --- | --- | --- | --- |
| Backend on Render | `backend` | `npm install` | `npm start`, health check `/api/health` |
| PostgreSQL on Render | Managed database | `npm run db:migrate:postgres` as a controlled release step | Use private/internal URL and provider TLS settings |
| Website on Vercel | `frontend` | `npm run build` | Vite `dist` |
| AR Companion on Vercel | Separate project at `/home/arch/tulidar/companion` | `npm run build` | Vite `dist`; `vercel.json` supplies SPA fallback |
| Private image store | Vercel Blob private store | Not part of frontend build | Backend-only authenticated reads |

`/api/health` reports database connectivity and schema readiness. Vercel project roots and domains are not configured in this repository. The checked-in website and companion `vercel.json` files currently provide only SPA fallbacks; they do not yet proxy `/api/*` to Render or mount the companion under `/ar`. The backend `vercel.json` describes Express on Vercel, while the documented target is Render. No `render.yaml` is supplied because the final database identifiers, service names, and secrets do not exist yet. These files are templates/configuration gaps, not deploy-ready provider wiring.

### Authentication and companion routing

The current session cookie is `HttpOnly`, host-only, `SameSite=Lax`, and `Secure` in production. A direct browser call from a Vercel website domain to an unrelated Render domain is not assumed to work with that cookie. Prefer routing `/api/*` through the website origin to Render, so the browser sees the cookie on its website host. Set `CORS_ORIGINS` to the exact website origin for any cross-origin requests that remain.

The companion calls relative `/api` paths with credentials and has no separate identity bridge. The companion must be mounted at a same-origin path such as `https://APP_HOST/ar/`, with its built static content served through the website Vercel project. Configure a Vercel rewrite for `/ar` and `/ar/*` to the companion project’s actual deployment origin, and ensure companion asset paths resolve from that mount. Configure the website’s `/api/*` proxy to the actual Render backend origin before launch. Those origins do not exist yet, so these provider-specific rewrite destinations remain manual configuration. Do not point `VITE_AR_COMPANION_URL` at a separate Vercel hostname unless an authenticated identity bridge is implemented and reviewed.

## Private storage verification

The API still authorizes a report owner, assigned collector, organization, or admin before reading a mapped private Blob object. PostgreSQL HTTP tests cover denial, authorized streaming, and missing-object behavior with a test adapter. They do **not** call Vercel Blob. Before production, create a private store, configure backend-only access, upload a non-sensitive preview object, verify authorized and unauthorized requests through the deployed backend, and confirm the token is absent from frontend bundles and browser requests. No storage account has been created here.

## First administrator and deployment order

`seed:admin` is a local SQLite development seed and is not a production bootstrap. There is no approved production administrator bootstrap yet; this blocks an operable launch. Define a one-time secure procedure before provisioning production accounts. Do not reuse development seed credentials.

After the blockers are closed:

1. Review current Render, Vercel, PostgreSQL, and Blob pricing and plan limits; no pricing has been checked or services provisioned.
2. Create preview PostgreSQL and private Blob resources. Set `DATABASE_URL` only on the backend, apply migrations, and verify `/api/health`.
3. Complete the SQLite-to-PostgreSQL import/reconciliation if existing production data is in scope; preserve a source backup and the private mapping file.
4. Deploy the backend preview on Render, then configure the Vercel website API rewrite and `CORS_ORIGINS` for the exact website origin.
5. Deploy the companion static project and configure the website same-origin `/ar` rewrite and `/api` proxy. Confirm the citizen session survives the journey and the return link works.
6. Perform manual citizen, admin, organization, collector, rewards, media, camera, GPS, and mobile browser checks. Establish the first administrator using the reviewed bootstrap procedure.
7. Take provider backups, review rollback, then repeat configuration and data migration for production. Do not promote traffic until preview checks pass.

## Rollback

Keep a provider-supported PostgreSQL backup and the untouched SQLite source and local upload files until reconciliation is complete. Roll application services back to the previous compatible revisions while keeping the database schema at its current version unless backward compatibility has been confirmed. Do not rerun the importer as a rollback; it does not reverse changes. Restore a database backup only under an approved recovery procedure after writes stop. Reconcile media separately.

## Remaining manual checks

- Create Render/Vercel projects, choose domains, review costs and set private environment variables.
- Verify Render PostgreSQL TLS, connection pool sizing, migrations, backups, restore, and production health checks.
- Configure website `/api` and `/ar` same-origin rewrites with the real provider URLs and verify cookies over HTTPS.
- Configure real private Blob access and run authenticated media checks.
- Define and execute first production administrator bootstrap.
- Run real browser camera, GPS, permission-denied, responsive, Tamil/Hindi, and role-specific end-to-end checks.
- Review the large frontend/MapLibre build chunks and confirm acceptable production loading on target devices.

No services were deployed, no remote Git action was performed, and no cloud credentials were used.
