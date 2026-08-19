import { create } from "zustand"
import { devtools } from "zustand/middleware"

/**
 * UI STATE ONLY: whether the login popup is still showing in THIS session.
 *
 * The notification list, the unread count and the read/dismissed state are derived from the server in
 * `hooks/use-notifications.ts`. The old store rebuilt the whole array inside a fetch and kept a
 * hand-maintained `unreadCount` alongside it.
 *
 * Default `true` means "not closed yet this session" — the popup only actually shows when there are
 * also unread critical alerts. Closing the popup sets this to false.
 *
 * ⚠️ `dismissedIds` used to live here too. Dismissal is not session state: the alerts it hides are
 * recomputed from live data on every request, so a dismissed row reappeared on the next reload and
 * the Trash button did nothing durable. It is persisted per user now, alongside read state.
 */
export interface NotificationUIState {
  showLoginPopup: boolean

  setShowLoginPopup: (show: boolean) => void
}

export const useNotificationStore = create<NotificationUIState>()(
  devtools(
    (set) => ({
      showLoginPopup: true,

      setShowLoginPopup: (show) => set({ showLoginPopup: show }),
    }),
    { name: "notification-store" }
  )
)
