# Thulir deployment preparation status

## Current state

The backend is **not ready for a production Vercel deployment**. The application has 171 synchronous SQLite query sites and SQLite transactions across its controllers and middleware. `pg` is not a drop-in replacement: PostgreSQL queries are asynchronous, so enabling `DATABASE_URL` without converting those call sites would break authentication, reports, dispatch, workforce and admin routes. Production startup currently fails closed in `backend/src/db/index.js` to avoid silently creating an ephemeral SQLite database on a Function instance. The existing SQLite file is not modified by this deployment work.

Local development remains SQLite based. Vercel Blob support is implemented for report photos and collector proof images in a **private** Blob store, using an in-memory multipart upload capped at 4 MiB (below Vercel's 4.5 MB Function request limit). Private Blob reads pass through an authenticated media endpoint that checks report ownership, collector assignment, organization request, or admin role. In production, image review providers that only accept local filesystem paths are marked unavailable for Blob URLs.

## Services and configuration once the PostgreSQL adapter is completed

Create a Neon PostgreSQL project and a **private** Vercel Blob store. Configure these backend environment variables in Vercel (Production and Preview as appropriate):

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon pooled connection string, including credentials and database name |
| `BLOB_STORE_ID` | Store ID, normally injected when the private Blob store is connected to this Vercel project |
| `VERCEL_OIDC_TOKEN` | Injected by Vercel at runtime for connected Blob store access; do not set manually |
| `BLOB_READ_WRITE_TOKEN` | Optional private store read/write token for local or non-Vercel execution; prefer Vercel OIDC in deployment |
| `CORS_ORIGINS` | Comma-separated exact browser origins, such as `https://thulir.example` (no wildcard and no trailing slash) |
| `NODE_ENV` | `production` (Vercel normally supplies this for production deployments) |
| `SESSION_COOKIE_NAME` | Optional; defaults to `ecotrack_session` |
| `SESSION_TTL_HOURS` | Optional; defaults to `24` |

Keep `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD`, `ADMIN_SEED_NAME`, staff seed variables, `DB_PATH`, and `UPLOADS_DIR` out of production unless a reviewed production seed/migration tool explicitly needs them. Never place credentials in `VITE_*` variables.

For the frontend Vercel project, set `VITE_API_BASE_URL` to the deployed backend origin (for example `https://api.thulir.example`) and `VITE_APP_NAME=Thulir`. Use a custom frontend/backend domain pair under the same registrable domain (for example `app.thulir.example` and `api.thulir.example`): the browser sends the host-only cookie to the backend domain, and the cross-origin request remains same-site under `SameSite=Lax`. Add the frontend's exact origin to backend `CORS_ORIGINS`. Do not use unrelated `*.vercel.app` domains for authenticated production traffic without a same-origin proxy.

Set each Vercel project's Root Directory to its own folder: `frontend` and `backend`. Frontend framework: Vite; build command: `npm run build`; output directory: `dist`. Backend framework: Express; Node.js runtime; Express entrypoint `src/app.js`; no static output directory. Its local start command remains `npm start`. Both folders now include `.env.example` placeholders and `vercel.json` files. Configure Preview and Production variables separately. Preview must use its own Neon database/branch and private Blob store or isolated prefixes; do not point Preview at production data.

## Remaining blockers

1. Convert all synchronous SQLite controller, auth middleware, migration, and seed operations to an asynchronous PostgreSQL adapter and add versioned PostgreSQL migrations. Preserve all current tables and foreign keys, then provide an idempotent SQLite-to-Postgres importer that preserves the original SQLite file.
2. Add database-backed integration tests against a temporary PostgreSQL database and verify the complete workflows before removing the production startup guard.
3. The read-only Blob upload mapper is available as `cd backend && BLOB_READ_WRITE_TOKEN=... npm run storage:migrate-uploads -- --out=/safe/path/uploads-blob-map.json`. It writes deterministic private Blob objects and a reference mapping, and leaves the SQLite database and local uploads intact. The PostgreSQL importer still needs to consume that mapping when it imports image columns. Current local URLs continue to work locally, but local files are not available to Vercel Functions.
4. Deployment checks against Neon and Blob require the project owner's Vercel/Neon credentials. No deployed tests were run as part of this change.

Do not remove the fail-closed production guard until blockers 1 and 2 are complete. Removing it now would make the website appear deployed while storing data in non-persistent function storage.

## Deployment sequence after blockers are closed

1. Create Neon and run the versioned migrations against a new database/branch.
2. Run the read-only SQLite-to-Postgres import and verify row counts, foreign keys, sequences, roles, sessions and assignments. Keep the SQLite file as the rollback source.
3. Create a private Blob store connected to the backend Vercel project. Run the upload mapping command above from a trusted machine with `BLOB_READ_WRITE_TOKEN`; have the importer replace only mapped local URLs in the Postgres target.
4. Configure backend Production and Preview variables separately. Use separate Neon branches and private Blob stores for Preview.
5. Create the backend Vercel project with Root Directory `backend`, Express framework, and Node.js runtime. Confirm `/api/health` and authenticated workflow tests on Preview.
6. Create the frontend Vercel project with Root Directory `frontend`, Vite framework, build command `npm run build`, output `dist`. Set `VITE_API_BASE_URL` to the backend's stable custom origin and `VITE_APP_NAME=Thulir`.
7. Add the frontend exact origin to backend `CORS_ORIGINS`; configure sibling custom domains (for example `app.thulir.example` and `api.thulir.example`) and test registration, login, cookies, media access and logout on Preview.
8. Promote to Production only after the cloud-backed workflow and persistence checks pass. No step here deploys or provisions a paid service automatically.
