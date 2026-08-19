import { create } from "zustand"
import { apiClient } from "@/lib/api"

interface SettingsState {
  trialStartDate: string
  trialEndDate: string
  isLoading: boolean
  error: string | null
  setTrialStartDate: (date: string) => void
  setTrialEndDate: (date: string) => void
  fetchTrialSettings: () => Promise<void>
  updateTrialSettings: (startDate: string, endDate: string) => Promise<boolean>
}

/**
 * Trial settings now go through `apiClient` to the Next tier, like every other browser call.
 *
 * WHAT THIS REPLACED, and why it had to change. This store used to build its own URL: with
 * `NEXT_PUBLIC_SERVER_URL` unset it asked for `/express-api/settings/trial`, an **nginx** location.
 * That works only when the browser reaches the app through nginx on :80. Opened on :3000 — which is
 * exactly how **TYJ's server serves the app, because it has no nginx** (`HANDOFF` §3) — both the GET
 * and the PUT returned `404 Not Found`, so the trial page could neither display nor save its dates.
 *
 * `app/api/settings/trial/route.ts` proxies to Express, so there is no nginx dependency left. This
 * also removes the last two raw `fetch()` calls in the UI layer and the last browser→Express-direct
 * caller, which `STATE.md` §5 had open as a decision.
 */
export const useSettingsStore = create<SettingsState>()((set) => ({
  trialStartDate: '2025-08-30T14:33:00.000Z',
  trialEndDate: '2025-10-20T23:59:59.999Z',
  isLoading: false,
  error: null,
  
  setTrialStartDate: (date: string) => set({ trialStartDate: date }),
  setTrialEndDate: (date: string) => set({ trialEndDate: date }),

  fetchTrialSettings: async () => {
    try {
      set({ isLoading: true, error: null })
      const data = await apiClient.get<{ success: boolean; trialStartDate: string; trialEndDate: string }>(
        '/settings/trial'
      )
      if (data.success) {
        set({
          trialStartDate: data.trialStartDate,
          trialEndDate: data.trialEndDate,
          isLoading: false
        })
      } else {
        set({ isLoading: false })
      }
    } catch (error: any) {
      console.error('Error fetching settings:', error)
      set({ error: error.message, isLoading: false })
    }
  },

  updateTrialSettings: async (startDate: string, endDate: string) => {
    try {
      set({ isLoading: true, error: null })
      const data = await apiClient.put<{ success: boolean; message?: string; data: { trialStartDate: string; trialEndDate: string } }>(
        '/settings/trial',
        { trialStartDate: startDate, trialEndDate: endDate }
      )
      if (!data.success) {
        throw new Error(data.message || 'Failed to update trial settings')
      }

      set({
        trialStartDate: data.data.trialStartDate,
        trialEndDate: data.data.trialEndDate,
        isLoading: false
      })
      return true
    } catch (error: any) {
      console.error('Error updating settings:', error)
      set({ error: error.message, isLoading: false })
      return false
    }
  }
}))
