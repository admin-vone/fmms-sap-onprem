import { create } from "zustand"
import { navigation as defaultNavigation } from "@/data/navigation"
import type { NavigationItem, NavigationState } from "@/types/navigation"

export const useNavigationStore = create<NavigationState>((set) => ({
  currentPath: "/",
  isLoading: false,
  loadingRoute: null,
  breadcrumbs: [],
  defaultNavItems: defaultNavigation,

  setCurrentPath: (path) => set({ currentPath: path, loadingRoute: null, isLoading: false }),
  setLoading: (isLoading) => set({ isLoading }),
  setLoadingRoute: (route) => set({ loadingRoute: route, isLoading: true }),
  setBreadcrumbs: (breadcrumbs) => set({ breadcrumbs }),

  navigateWithLoading: (href: string) => {
    set((state) => {
      if (state.currentPath === href) {
        return { isLoading: false, loadingRoute: null }
      }
      return { loadingRoute: href, isLoading: true }
    })
  },

  getFullNavigation: () => {
    return JSON.parse(JSON.stringify(defaultNavigation)) // Deep clone to avoid mutation issues
  },
}))
