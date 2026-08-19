import { SERVER_BASE_URL } from '@/lib/http/server-url'

/**
 * Is the demo trial over, and does this user care?
 *
 * ONE definition, read by both enforcement points — `middleware.ts` (page routes) and
 * `lib/http/with-auth.ts` (writes). The Reports module exists in its current shape because four
 * places each computed their own window and drifted apart; this feature does not repeat that.
 *
 * EDGE-SAFE ON PURPOSE. `middleware.ts` runs in the edge runtime, so this file may use `fetch` and
 * `process.env` and nothing else — no mongoose, no node:crypto. That is why the trial date is read
 * over HTTP from Express rather than straight out of Mongo.
 */

export { TRIAL_BYPASS_EMAIL, TRIAL_ENDED_MESSAGE, TRIAL_SALES_EMAIL } from '@/lib/trial-shared'
import { TRIAL_BYPASS_EMAIL } from '@/lib/trial-shared'

/** How long a fetched trial date is trusted. Matches the 30s auth cache idea in `lib/auth-helpers.ts`. */
const CACHE_TTL_MS = 60_000

let cached: { at: number; endDate: Date | null } | null = null

/**
 * The configured trial end date, or `null` when it cannot be determined.
 *
 * `GET /api/settings/trial` is unauthenticated (`server/src/routes/settings.ts:11`), so this needs no
 * token plumbing and works from middleware, where there is no user context yet.
 */
export async function getTrialEndDate(): Promise<Date | null> {
  const now = Date.now()
  if (cached && now - cached.at < CACHE_TTL_MS) return cached.endDate

  let endDate: Date | null = null
  try {
    const response = await fetch(`${SERVER_BASE_URL}/api/settings/trial`, {
      // Next would otherwise cache this response for the life of the process and the lock would
      // never notice the date being changed in /settings.
      cache: 'no-store',
    })
    if (response.ok) {
      const body = await response.json()
      const parsed = body?.trialEndDate ? new Date(body.trialEndDate) : null
      if (parsed && !Number.isNaN(parsed.getTime())) endDate = parsed
    }
  } catch {
    // Swallowed deliberately — see the fail-open note on `isTrialLocked`.
  }

  cached = { at: now, endDate }
  return endDate
}

/**
 * True when this user must be restricted to the Dashboard.
 *
 * FAILS OPEN. If the settings endpoint is unreachable or the date is unreadable, `getTrialEndDate`
 * returns null and this returns false — a backend blip must not lock a working demo in front of the
 * client. The opposite bias belongs to `middleware.ts`, which fails CLOSED on a missing or forged
 * cookie: an unreachable backend is an accident, a missing cookie during an expired trial is not.
 */
export async function isTrialLocked(email?: string | null): Promise<boolean> {
  if (email && email.toLowerCase() === TRIAL_BYPASS_EMAIL) return false

  const endDate = await getTrialEndDate()
  if (!endDate) return false

  return Date.now() > endDate.getTime()
}

/** Test seam: drops the cached date so a probe can flip the trial date and see it take effect. */
export function resetTrialCache(): void {
  cached = null
}
