# Thulir frontend

Citizen reporting, organisation registry, administration and collector workflows for Thulir — **Report. Resolve. Renew.**

Use `npm install` and `npm run dev` for local development. Keep `VITE_API_BASE_URL` empty locally so browser requests use the Vite `/api` proxy to `http://localhost:5000`; this also works when Vite falls forward from port 5173 to 5174. For a deployment whose API is on a different origin, set `VITE_API_BASE_URL` in that deployment's build environment to the API origin. `npm run build` creates the production bundle.

The separate AR Companion project lives at `/home/arch/tulidar/companion` and runs at `http://localhost:5174/` in development. A production launch is intentionally disabled unless `VITE_AR_COMPANION_URL` points to a same-origin route that serves that companion build. Same-origin hosting preserves the website's citizen session for its reward API calls; cross-origin launch is not enabled because the companion has no separate identity bridge.

Internal storage keys and API identifiers remain unchanged for compatibility.
