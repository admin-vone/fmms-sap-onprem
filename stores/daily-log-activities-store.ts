import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import type { DailyLogActivity } from '@/types/daily-log-activity';

/**
 * UI STATE ONLY.
 *
 * Activities and stats come from React Query (`hooks/use-daily-log.ts`). The filter values live here
 * because they are UI selections; they are fed into the query key, and the key drives the request —
 * all filtering on this module is server-side (the old store's `filterActivities()` was a documented
 * no-op for exactly that reason).
 */
export interface DailyLogActivitiesUIState {
  searchTerm: string;
  statusFilter: string;
  priorityFilter: string;
  departmentFilter: string;
  /** 'planned' | 'unplanned' | 'not_recorded' | '' — TYJ asked for planned/unplanned, 6 Aug 2026. */
  downtimeTypeFilter: string;
  /** 'yes' | 'no' | '' — separates activities that cost production time from those that did not. */
  hasDowntimeFilter: string;
  dateRange: { startDate: string; endDate: string };
  currentPage: number;

  isDialogOpen: boolean;
  isEditMode: boolean;
  isViewDialogOpen: boolean;
  selectedActivity: DailyLogActivity | null;

  setSearchTerm: (term: string) => void;
  setStatusFilter: (status: string) => void;
  setPriorityFilter: (priority: string) => void;
  setDepartmentFilter: (department: string) => void;
  setDowntimeTypeFilter: (downtimeType: string) => void;
  setHasDowntimeFilter: (hasDowntime: string) => void;
  setDateRange: (range: { startDate: string; endDate: string }) => void;
  setCurrentPage: (page: number) => void;
  resetFilters: () => void;

  setDialogOpen: (open: boolean) => void;
  setEditMode: (editMode: boolean) => void;
  setViewDialogOpen: (open: boolean) => void;
  setSelectedActivity: (activity: DailyLogActivity | null) => void;
  clearSelectedActivity: () => void;
}

const DEFAULT_FILTERS = {
  searchTerm: '',
  statusFilter: '',
  priorityFilter: '',
  departmentFilter: '',
  downtimeTypeFilter: '',
  hasDowntimeFilter: '',
  dateRange: { startDate: '', endDate: '' },
  currentPage: 1,
};

export const useDailyLogActivitiesStore = create<DailyLogActivitiesUIState>()(
  devtools(
    immer((set) => ({
      ...DEFAULT_FILTERS,

      isDialogOpen: false,
      isEditMode: false,
      isViewDialogOpen: false,
      selectedActivity: null,

      // Every filter change resets to page 1 — a narrower result set must not strand the user on a
      // page that no longer exists.
      setSearchTerm: (term) =>
        set((state) => {
          state.searchTerm = term;
          state.currentPage = 1;
        }),

      setStatusFilter: (status) =>
        set((state) => {
          state.statusFilter = status;
          state.currentPage = 1;
        }),

      setPriorityFilter: (priority) =>
        set((state) => {
          state.priorityFilter = priority;
          state.currentPage = 1;
        }),

      setDepartmentFilter: (department) =>
        set((state) => {
          state.departmentFilter = department;
          state.currentPage = 1;
        }),

      setDowntimeTypeFilter: (downtimeType) =>
        set((state) => {
          state.downtimeTypeFilter = downtimeType;
          state.currentPage = 1;
        }),

      setHasDowntimeFilter: (hasDowntime) =>
        set((state) => {
          state.hasDowntimeFilter = hasDowntime;
          state.currentPage = 1;
        }),

      setDateRange: (range) =>
        set((state) => {
          state.dateRange = range;
          state.currentPage = 1;
        }),

      setCurrentPage: (page) =>
        set((state) => {
          state.currentPage = page;
        }),

      resetFilters: () =>
        set((state) => {
          Object.assign(state, DEFAULT_FILTERS);
        }),

      setDialogOpen: (open) =>
        set((state) => {
          state.isDialogOpen = open;
          if (!open) {
            state.selectedActivity = null;
            state.isEditMode = false;
          }
        }),

      setEditMode: (editMode) =>
        set((state) => {
          state.isEditMode = editMode;
        }),

      setViewDialogOpen: (open) =>
        set((state) => {
          state.isViewDialogOpen = open;
          if (!open) {
            state.selectedActivity = null;
          }
        }),

      setSelectedActivity: (activity) =>
        set((state) => {
          state.selectedActivity = activity;
        }),

      clearSelectedActivity: () =>
        set((state) => {
          state.selectedActivity = null;
          state.isEditMode = false;
        }),
    })),
    {
      name: 'daily-log-activities-store',
    }
  )
);
