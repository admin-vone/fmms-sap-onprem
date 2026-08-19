import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import type { CalendarEvent, CalendarFilter } from '@/types/calendar';

/**
 * UI STATE ONLY: which month is shown, which view, which event is selected, and the filter toggles.
 *
 * Events, leaves, overtimes and the reports come from React Query (`hooks/use-calendar.ts`). The old
 * store also carried a module-level `lastFetchedRange` cache and an `isLoading` guard, both invented
 * to stop the same month being fetched twice — the query key does that natively, so both are gone.
 */
const defaultFilters: CalendarFilter = {
  showLeaves: true,
  showShifts: true,
  showOvertime: true,
  showSafetyInspections: true,
  showMaintenance: true,
  showTickets: true,
  showDailyActivities: true,
  showHolidays: true,
  departments: [],
  employees: [],
  priorities: [],
  statuses: [],
};

export interface CalendarUIState {
  filters: CalendarFilter;
  selectedDate: string | null;
  selectedEvent: CalendarEvent | null;
  viewType: 'month' | 'week' | 'day' | 'list';
  currentDate: Date;

  updateFilters: (filters: Partial<CalendarFilter>) => void;
  setSelectedDate: (date: string | null) => void;
  setSelectedEvent: (event: CalendarEvent | null) => void;
  setViewType: (viewType: 'month' | 'week' | 'day' | 'list') => void;
  setCurrentDate: (date: Date) => void;

  navigateToMonth: (year: number, month: number) => void;
  goToPreviousMonth: () => void;
  goToNextMonth: () => void;
  goToToday: () => void;
}

export const useCalendarStore = create<CalendarUIState>()(
  devtools(
    immer((set, get) => ({
      filters: defaultFilters,
      selectedDate: null,
      selectedEvent: null,
      viewType: 'month',
      currentDate: new Date(),

      updateFilters: (newFilters) =>
        set((state) => {
          state.filters = { ...state.filters, ...newFilters };
        }),

      setSelectedDate: (date) =>
        set((state) => {
          state.selectedDate = date;
        }),

      setSelectedEvent: (event) =>
        set((state) => {
          state.selectedEvent = event;
        }),

      setViewType: (viewType) =>
        set((state) => {
          state.viewType = viewType;
        }),

      setCurrentDate: (date) =>
        set((state) => {
          state.currentDate = date;
        }),

      // Changing the month changes the query key, which is what fetches. No imperative fetch here.
      navigateToMonth: (year, month) =>
        set((state) => {
          state.currentDate = new Date(year, month, 1);
        }),

      goToPreviousMonth: () => {
        const { currentDate } = get();
        get().navigateToMonth(currentDate.getFullYear(), currentDate.getMonth() - 1);
      },

      goToNextMonth: () => {
        const { currentDate } = get();
        get().navigateToMonth(currentDate.getFullYear(), currentDate.getMonth() + 1);
      },

      goToToday: () => {
        const today = new Date();
        get().navigateToMonth(today.getFullYear(), today.getMonth());
      },
    })),
    { name: 'calendar-store' }
  )
);
