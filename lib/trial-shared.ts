/**
 * The two trial constants BOTH tiers need.
 *
 * Separate from `lib/trial.ts` only because that file imports `lib/http/server-url.ts`, which is
 * marked server-side-only ("Browser code must never import this"). The sidebar needs to know who the
 * bypass account is in order to decide whether to grey itself out, and importing `lib/trial.ts` to
 * get one string would pull the Express base URL into the browser bundle.
 */

/**
 * The one account the trial lock never applies to.
 *
 * ⚠️ Hardcoded on the owner's explicit instruction (1 Aug 2026). This password is BURNED — it shipped
 * in plaintext in `test_apis.js` and rotating it is still open owner action #4 — and changing the
 * bypass means a code edit plus a full amd64 rebuild and redeploy.
 */
export const TRIAL_BYPASS_EMAIL = 'tyjdemo@tyjfood.com'

/** One wording, so the sidebar, the toast and the 403 body cannot drift apart. */
export const TRIAL_ENDED_MESSAGE = 'Trial ended. Please contact sales@voneautomation.com'

/** Where an expired-trial user is told to go. */
export const TRIAL_SALES_EMAIL = 'sales@voneautomation.com'

/**
 * The platform-owner account: the only one that may reach Settings and Profile.
 *
 * Deliberately its OWN constant rather than an alias of `TRIAL_BYPASS_EMAIL`, even though the value
 * is the same today. They answer different questions — "who survives an expired trial" and "who
 * administers this deployment" — and collapsing them would mean a future change to one silently
 * moved the other.
 *
 * Route enforcement lives in `middleware.ts`. Hiding the menu entries is presentation only and
 * cannot be relied on: it is there so the app looks coherent, not to keep anyone out.
 */
export const PLATFORM_ADMIN_EMAIL = 'tyjdemo@tyjfood.com'

/** Case-insensitive, because an email typed with different casing is the same account. */
export function isPlatformAdmin(email?: string | null): boolean {
  return !!email && email.toLowerCase() === PLATFORM_ADMIN_EMAIL
}

/** Routes only the platform admin may open. Matched as exact path or path prefix. */
export const PLATFORM_ADMIN_PATHS = ['/settings', '/profile'] as const

export function isPlatformAdminPath(pathname: string): boolean {
  return PLATFORM_ADMIN_PATHS.some(
    (base) => pathname === base || pathname.startsWith(`${base}/`),
  )
}
