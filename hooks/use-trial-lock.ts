import { useAuthStore } from '@/stores/auth-store'
import { useSettingsStore } from '@/stores/settings-store'
import { TRIAL_BYPASS_EMAIL } from '@/lib/trial-shared'

/**
 * Whether the trial has expired for the current user, and whether a given route is closed by it.
 *
 * This is the COSMETIC half of the lock — it lets a surface grey itself out so the app looks locked
 * rather than broken. Enforcement is `middleware.ts` (redirect) plus `lib/http/with-auth.ts` (403 on
 * writes); neither can be edited away in dev tools. Nothing here may be relied on for security.
 *
 * It lives in one place because the rule was previously inline in `app-sidebar.tsx` only, so the
 * Dashboard's own buttons did not know about it and sent users at locked routes — they bounced back
 * with a toast instead of being visibly unavailable like every sidebar entry.
 */
export function useTrialLock() {
  const { user } = useAuthStore()
  const { trialEndDate } = useSettingsStore()

  const trialLocked =
    user?.email?.toLowerCase() !== TRIAL_BYPASS_EMAIL &&
    !!trialEndDate &&
    Date.now() > new Date(trialEndDate).getTime()

  /** The Dashboard stays open; everything else closes. */
  const isLockedRoute = (href: string) => trialLocked && href !== '/'

  return { trialLocked, isLockedRoute }
}
