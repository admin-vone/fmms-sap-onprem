import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MeetingMinutes, MeetingMinutesFilters } from '@/types/meeting-minutes';

/**
 * UI STATE ONLY.
 *
 * Meeting minutes and stats come from React Query (`hooks/use-meeting-minutes.ts`), which also keeps
 * the old selector-hook names so the consumers did not have to be rewritten around a new shape.
 * `filters` stays here — it is a UI selection that feeds the query key.
 */
export interface MeetingMinutesUIState {
  filters: MeetingMinutesFilters;
  selectedMeetingMinutes: MeetingMinutes | null;
  isViewDialogOpen: boolean;

  setFilters: (filters: MeetingMinutesFilters) => void;
  setSelectedMeetingMinutes: (meetingMinutes: MeetingMinutes | null) => void;
  setViewDialogOpen: (open: boolean) => void;
}

const initialFilters: MeetingMinutesFilters = {
  page: 1,
  limit: 10,
  sortBy: 'meetingDateTime',
  sortOrder: 'desc',
  status: 'all',
};

export const useMeetingMinutesStore = create<MeetingMinutesUIState>()(
  persist(
    (set) => ({
      filters: initialFilters,
      selectedMeetingMinutes: null,
      isViewDialogOpen: false,

      setFilters: (filters) => set((state) => ({ filters: { ...state.filters, ...filters } })),
      setSelectedMeetingMinutes: (meetingMinutes) => set({ selectedMeetingMinutes: meetingMinutes }),
      setViewDialogOpen: (open) => set({ isViewDialogOpen: open }),
    }),
    {
      name: 'meeting-minutes-store',
      partialize: (state) => ({ filters: state.filters }),
    }
  )
);
