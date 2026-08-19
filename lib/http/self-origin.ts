import type { NextRequest } from 'next/server'

/**
 * The origin to use when a route calls the app's OWN API over HTTP.
 *
 * ── The bug this now fixes (found 1 Aug 2026, live in Docker) ─────────────────────────────────
 * This used to derive the origin from the request's forwarded headers:
 *
 *     `${x-forwarded-proto || 'http'}://${x-forwarded-host || host || 'localhost:3000'}`
 *
 * That is the origin the BROWSER used, which is not an address the container can call. On the
 * on-prem stack the browser reaches the app through nginx on port 80, so `host` is `localhost` and
 * this returned `http://localhost` — but inside the frontend container nothing listens on 80; Next
 * binds :3000. Every internal call therefore failed with ECONNREFUSED, and because
 * `makeInternalAPICall` swallows the error and returns an empty payload, the Reports page rendered
 * **every figure as zero** on the deployed system while looking perfectly healthy in `next dev`,
 * where the browser's origin and the server's listener happen to be the same `localhost:3000`.
 * Confirmed from the container log:
 *     Internal API call error: http://localhost/api/assets... ECONNREFUSED
 * with 55 assets and 228 maintenance records sitting in the database.
 *
 * ── Why loopback is right, not just a patch ───────────────────────────────────────────────────
 * A self-call never wants the public origin. It wants THIS process. Loopback plus the port the
 * server is bound to is correct in every topology — bare `next dev`, behind nginx, behind a load
 * balancer, or with the host published on a different port — and it removes a pointless round trip
 * out through the proxy and back. The forwarded host was only ever correct by coincidence.
 *
 * `SELF_ORIGIN` overrides it for the case this cannot know about: a deployment that puts the app
 * behind a basePath, or binds it to something other than `PORT`.
 *
 * NOTE: a route calling its own API over HTTP is a bug, not a pattern — it re-pays auth, JSON
 * serialization and a network hop to reach a Mongo query in the same process. This helper exists
 * to make the remaining sites correct until they are converted to direct service calls
 * (docs/ARCHITECTURE_PLAN.md Phase 6). Do not add new callers.
 */
export function getSelfOrigin(_request?: NextRequest): string {
  const override = process.env.SELF_ORIGIN
  if (override) return override.replace(/\/+$/, '')

  // `PORT` is what the Next server binds to — compose sets it and the standalone server reads it.
  const port = process.env.PORT || '3000'
  return `http://127.0.0.1:${port}`
}
