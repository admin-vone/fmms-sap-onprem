import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { TRIAL_BYPASS_EMAIL, isTrialLocked } from "@/lib/trial"
import { isPlatformAdmin, isPlatformAdminPath } from "@/lib/trial-shared"

/**
 * Brute-force limit on the login endpoint.
 *
 * This is the login path that MATTERS: the browser posts to `/api/auth/login` on this tier
 * (`stores/auth-store.ts:30`), and that route authenticates against Mongo directly
 * (`app/api/auth/login/route.ts` — `Employee.findOne` + `comparePassword`). It never reaches Express,
 * so the Express limiter in `server/src/index.ts` does not cover it.
 *
 * nginx carries the same 10-per-minute rule, but nginx does NOT run on TYJ's server, so without this
 * their login has no brute-force protection at all.
 *
 * ponytail: in-memory fixed window, per instance. A plain Map beats a dependency for ~20 lines, and
 * TYJ runs one replica. Move the counter into Mongo if a second replica is ever added — the same
 * constraint `lib/sap/` already documents.
 */
const WINDOW_MS = 60_000
const MAX_ATTEMPTS = 10

const hits = new Map<string, { count: number; resetAt: number }>()

/**
 * ⚠️ Forwarded headers are CLIENT-CONTROLLED unless a proxy you own overwrites them.
 *
 * This function used to read `x-forwarded-for` / `x-real-ip` unconditionally, and that made the
 * limiter useless: 20 login attempts each carrying a different spoofed `X-Forwarded-For` all passed
 * (measured — 20 through, 0 blocked). TYJ's server has no nginx, so nothing overwrites the header
 * and an attacker just rotates it.
 *
 * They are trusted ONLY when `TRUST_PROXY=1` says a real proxy sits in front (nginx, which sets both
 * headers at nginx.conf:61-62 and strips whatever the client sent). Otherwise the connection address
 * is the key — spoofable only by actually having that address.
 */
const TRUST_PROXY = process.env.TRUST_PROXY === "1"

function clientKey(request: NextRequest): string {
  if (TRUST_PROXY) {
    const forwarded = request.headers.get("x-forwarded-for")
    const trusted =
      request.headers.get("x-real-ip") ||
      (forwarded ? forwarded.split(",")[0]!.trim() : "")
    if (trusted) return trusted
  }
  // `NextRequest.ip` is populated by the Node runtime from the connection.
  return (request as unknown as { ip?: string }).ip || "direct"
}

/* ─────────────────────────── trial lock ─────────────────────────── */

/**
 * Pages that stay reachable once the trial has ended. Everything else redirects to the Dashboard.
 *
 * `/` is the Dashboard. `/login` must stay open or an expired trial would lock users out of
 * authenticating at all, and the owner's ruling is that they still log in and land on a locked
 * Dashboard carrying the expiry message.
 */
const TRIAL_OPEN_PATHS = new Set(["/", "/login"])

/** base64url -> bytes. `atob` exists in the edge runtime; `Buffer` does not. */
function b64urlToBytes(value: string): Uint8Array {
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=")
  const binary = atob(b64)
  return Uint8Array.from(binary, (ch) => ch.charCodeAt(0))
}

/**
 * Who the request belongs to, from the `auth-token` cookie, or null if it is missing, expired or forged.
 *
 * The signature is VERIFIED — that is the whole reason the bypass can be trusted. The cookie is
 * deliberately not httpOnly (the same token already sits in `localStorage`, so a readable cookie adds
 * no exposure that is not already there), so a user can edit it freely in dev tools. Without
 * `JWT_SECRET` they cannot produce one that verifies, and an unverifiable cookie is treated as no
 * identity at all — which fails closed.
 *
 * Verified with WEB CRYPTO rather than a library. `jsonwebtoken` needs node:crypto and cannot run in
 * the edge runtime at all; `jose` can, but it is present only as a transitive dependency of
 * `next-auth`, which `HANDOFF` §7.4 lists as unused and slated for removal. Basing the trial lock on
 * a package the project intends to delete would break this on the day someone deletes it.
 */
async function emailFromCookie(request: NextRequest): Promise<string | null> {
  const token = request.cookies.get("auth-token")?.value
  const secret = process.env.JWT_SECRET
  if (!token || !secret) return null

  try {
    const [headerB64, payloadB64, signatureB64] = token.split(".")
    if (!headerB64 || !payloadB64 || !signatureB64) return null

    // Pin the algorithm. Accepting whatever the token declares is the classic JWT confusion bug —
    // a token claiming `alg: none` must never be treated as signed.
    const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(headerB64)))
    if (header?.alg !== "HS256") return null

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    )
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      b64urlToBytes(signatureB64),
      new TextEncoder().encode(`${headerB64}.${payloadB64}`),
    )
    if (!valid) return null

    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(payloadB64)))
    // Expiry is checked by hand here because, unlike a JWT library, Web Crypto only answers
    // "is this signature genuine" — an expired token is genuinely signed and must still be refused.
    if (typeof payload?.exp === "number" && Date.now() >= payload.exp * 1000) return null

    return typeof payload?.email === "string" ? payload.email : null
  } catch {
    // Malformed base64, malformed JSON, or a tampered segment. No identity.
    return null
  }
}

/**
 * Hold every route except the Dashboard once the trial has expired.
 *
 * FAILS CLOSED, and that is the property the whole feature rests on: a request with no readable
 * cookie is redirected, so deleting or corrupting the cookie in dev tools tightens the lock instead
 * of removing it. The only way through is a cookie that verifies AND carries the bypass address.
 *
 * (`lib/trial.ts` fails OPEN in the other direction — if the settings endpoint is unreachable
 * nothing is locked. An unreachable backend is an accident; a missing cookie is not.)
 */
async function trialRedirect(request: NextRequest): Promise<NextResponse | null> {
  const { pathname } = request.nextUrl

  if (TRIAL_OPEN_PATHS.has(pathname)) return null
  // API routes are governed by `lib/http/with-auth.ts`, which blocks writes with a 403. Redirecting
  // them here would turn every read the Dashboard needs into an HTML redirect.
  //
  // `/express-api/` is nginx's passthrough to the Express tier. On :80 nginx handles it and it never
  // reaches this middleware at all — but on :3000 (which is how TYJ's server serves the app, having
  // no nginx) it does, and redirecting an API call to an HTML page turns a clean 404 into a confusing
  // one. It is a data path either way, so it is excluded for the same reason `/api/` is.
  if (pathname.startsWith("/api/") || pathname.startsWith("/express-api/")) return null

  const email = await emailFromCookie(request)
  if (email && email.toLowerCase() === TRIAL_BYPASS_EMAIL) return null

  if (!(await isTrialLocked(email))) return null

  const url = request.nextUrl.clone()
  url.pathname = "/"
  // Middleware cannot raise a toast; the Dashboard reads this once and then strips it.
  url.search = "?locked=1"
  return NextResponse.redirect(url)
}

/**
 * Hold `/settings` and `/profile` for the platform-owner account.
 *
 * This is the ENFORCEMENT half. Hiding the menu entries is presentation: a user who types the URL
 * still reaches the page, and `/settings` previously relied on a client-side redirect that renders
 * the page first. Fails closed on the same terms as the trial lock — an unreadable or forged cookie
 * is no identity, and no identity is refused.
 */
async function adminOnlyRedirect(request: NextRequest): Promise<NextResponse | null> {
  const { pathname } = request.nextUrl

  if (!isPlatformAdminPath(pathname)) return null
  // Data paths are governed by `lib/http/with-auth.ts`; redirecting them to HTML breaks callers.
  if (pathname.startsWith("/api/") || pathname.startsWith("/express-api/")) return null

  if (isPlatformAdmin(await emailFromCookie(request))) return null

  const url = request.nextUrl.clone()
  url.pathname = "/"
  return NextResponse.redirect(url)
}

export async function middleware(request: NextRequest) {
  // Only the login POST is limited. Widening this to every /api call would throttle the app's own
  // page loads, which fire many requests per view.
  const isLogin =
    request.nextUrl.pathname === "/api/auth/login" && request.method === "POST"

  if (!isLogin) {
    return (
      (await adminOnlyRedirect(request)) ??
      (await trialRedirect(request)) ??
      NextResponse.next()
    )
  }

  const now = Date.now()
  const key = clientKey(request)
  const entry = hits.get(key)

  if (!entry || now > entry.resetAt) {
    hits.set(key, { count: 1, resetAt: now + WINDOW_MS })
  } else {
    entry.count += 1
    if (entry.count > MAX_ATTEMPTS) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000)
      return NextResponse.json(
        {
          success: false,
          message: "Too many login attempts. Please wait a minute and try again.",
        },
        { status: 429, headers: { "Retry-After": String(retryAfter) } }
      )
    }
  }

  // Bound the map: without this it grows one entry per distinct IP, forever.
  if (hits.size > 5_000) {
    for (const [k, v] of hits) if (now > v.resetAt) hits.delete(k)
  }

  return NextResponse.next()
}

export const config = {
  // ⚠️ `api/auth` was EXCLUDED here before, so this middleware never ran on the login route. A
  // limiter added without fixing the matcher looks installed and silently does nothing.
  // `/api/auth/login` is now matched explicitly; everything else keeps the original exclusions so no
  // other behaviour changes.
  matcher: [
    "/api/auth/login",
    "/((?!api/auth|_next/static|_next/image|favicon.ico|public|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
