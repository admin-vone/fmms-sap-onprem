import { NextRequest, NextResponse } from 'next/server'
import { withAuth } from '@/lib/http/with-auth'
import { authHeader } from '@/lib/http/bearer'
import { SERVER_BASE_URL } from '@/lib/http/server-url'
import { resetTrialCache } from '@/lib/trial'

/**
 * The trial dates, proxied to Express like every other cross-tier read in this app.
 *
 * WHY THIS ROUTE NOW EXISTS. `stores/settings-store.ts` was the last piece of browser code calling
 * Express directly. With `NEXT_PUBLIC_SERVER_URL` baked empty it asked for `/express-api/settings/trial`,
 * which is an **nginx** location — so it only ever worked when the browser reached the app through
 * nginx on :80. Opening the app on :3000 gave `404 Not Found` on the GET and the PUT, so the trial
 * page could neither load nor save.
 *
 * That is not a local-only inconvenience: **TYJ's server has no nginx and serves the app on :3000**
 * (`HANDOFF` §3), so the trial settings page was broken on the deployment this feature exists for.
 * Routing through `/api` removes the dependency on a proxy that is not there.
 *
 * This closes the open question in `STATE.md` §5 ("add the proxy route, or accept the direct-to-Express
 * call as permanent?") in favour of the proxy, and with it the last raw `fetch()` in the UI layer and
 * the last browser→Express-direct caller.
 */

/**
 * Unauthenticated on purpose, matching the Express route it proxies
 * (`server/src/routes/settings.ts:11` has no `validateJWT`).
 *
 * Hand-rolled rather than `withAuth` for the same reason `auth/validate` is: the sidebar's trial
 * indicator calls this during boot, and a 401 here would be caught by the global interceptor in
 * `components/auth-guard.tsx` and turned into a LOGOUT. That is the exact failure that used to sign
 * users out when they opened the Parts page (STATE.md §2).
 */
export async function GET(request: NextRequest) {
  try {
    const response = await fetch(`${SERVER_BASE_URL}/api/settings/trial`, {
      headers: { 'Content-Type': 'application/json', ...authHeader(request) },
      cache: 'no-store',
    })
    const data = await response.json()
    return NextResponse.json(data, { status: response.status })
  } catch (error) {
    console.error('Error fetching trial settings:', error)
    return NextResponse.json({ success: false, message: 'Server Error' }, { status: 502 })
  }
}

/**
 * Express enforces super_admin on this (`requireAccessLevel(['super_admin'])`), so the caller's own
 * token is forwarded rather than re-implementing the rule here — the same two-trust-model split
 * every other proxy route uses.
 *
 * `withAuth` also applies the trial write-block, which is deliberate and load-bearing: once the trial
 * has expired only the bypass account may extend it, which is the whole point of the lock.
 */
export const PUT = withAuth(async ({ request }) => {
  const body = await request.json()

  const response = await fetch(`${SERVER_BASE_URL}/api/settings/trial`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...authHeader(request) },
    body: JSON.stringify(body),
  })

  const data = await response.json()

  // Drop the 60s cache so a new date takes effect NOW. Without this, whoever just extended the trial
  // would keep getting 403 on every write for up to a minute after saving — the lock reporting a
  // state that is no longer true, which reads as "the setting did not work".
  if (response.ok) resetTrialCache()

  return NextResponse.json(data, { status: response.status })
}, { connect: false })
