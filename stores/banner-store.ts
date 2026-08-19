import { create } from "zustand";
import { devtools } from "zustand/middleware";
import type { BannerMessage } from "@/types/banner";

/**
 * UI STATE ONLY: the banner dialog and which banner is being edited.
 *
 * Banner messages come from React Query (`hooks/use-banners.ts`). The old store held them plus FIVE
 * hand-rolled `fetch()` calls that each rebuilt the Authorization header from localStorage.
 */
export interface BannerUIState {
  isDialogOpen: boolean;
  currentBanner: BannerMessage | null;

  setDialogOpen: (open: boolean) => void;
  setEditBanner: (banner: BannerMessage | null) => void;
}

export const useBannerStore = create<BannerUIState>()(
  devtools(
    (set) => ({
      isDialogOpen: false,
      currentBanner: null,

      setDialogOpen: (open) =>
        set((state) => ({
          isDialogOpen: open,
          currentBanner: open ? state.currentBanner : null,
        })),

      setEditBanner: (banner) => set({ currentBanner: banner, isDialogOpen: true }),
    }),
    { name: "banner-store" }
  )
);
