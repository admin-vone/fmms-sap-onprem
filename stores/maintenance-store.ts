import { create } from "zustand"
import { devtools, persist } from "zustand/middleware"
import { immer } from "zustand/middleware/immer"
import type { MaintenanceRecord, MaintenanceSchedule } from "@/types/maintenance"

/**
 * UI STATE ONLY.
 *
 * Schedules, records and stats now come from React Query (`hooks/use-maintenance.ts`); the filtered
 * lists are derived in the consumer with `useMemo` (`lib/domain/maintenance/filters.ts`). What is
 * left here is what Zustand is actually for: the filter selections, which dialog is open, and which
 * row is selected.
 *
 * The old store held all of it, and called `get().filterSchedules()` INSIDE an immer `set()` recipe
 * — where the nested write is discarded. It only appeared to work because the page re-ran the filter
 * from a `useEffect` outside `set()`. Deriving the list makes that whole class of bug impossible.
 */
export interface MaintenanceUIState {
  searchTerm: string
  statusFilter: string
  priorityFilter: string
  frequencyFilter: string
  dateFilter: string

  isScheduleDialogOpen: boolean
  isRecordDialogOpen: boolean
  selectedSchedule: MaintenanceSchedule | null
  selectedRecord: MaintenanceRecord | null

  recordsPage: number

  setSearchTerm: (term: string) => void
  setStatusFilter: (status: string) => void
  setPriorityFilter: (priority: string) => void
  setFrequencyFilter: (frequency: string) => void
  setDateFilter: (dateFilter: string) => void

  setScheduleDialogOpen: (open: boolean) => void
  setRecordDialogOpen: (open: boolean) => void
  setSelectedSchedule: (schedule: MaintenanceSchedule | null) => void
  setSelectedRecord: (record: MaintenanceRecord | null) => void

  setRecordsPage: (page: number) => void
}

export const useMaintenanceStore = create<MaintenanceUIState>()(
  devtools(
    persist(
      immer((set) => ({
        searchTerm: "",
        statusFilter: "all",
        priorityFilter: "all",
        frequencyFilter: "all",
        dateFilter: "all",

        isScheduleDialogOpen: false,
        isRecordDialogOpen: false,
        selectedSchedule: null,
        selectedRecord: null,

        recordsPage: 1,

        setSearchTerm: (term) =>
          set((state) => {
            state.searchTerm = term
          }),

        setStatusFilter: (status) =>
          set((state) => {
            state.statusFilter = status
          }),

        setPriorityFilter: (priority) =>
          set((state) => {
            state.priorityFilter = priority
          }),

        setFrequencyFilter: (frequency) =>
          set((state) => {
            state.frequencyFilter = frequency
          }),

        // Changing the date filter re-keys the records query, which refetches with a new server-side
        // `startDate` bound. No imperative fetch needed.
        setDateFilter: (dateFilter) =>
          set((state) => {
            state.dateFilter = dateFilter
            state.recordsPage = 1
          }),

        setScheduleDialogOpen: (open) =>
          set((state) => {
            state.isScheduleDialogOpen = open
          }),

        setRecordDialogOpen: (open) =>
          set((state) => {
            state.isRecordDialogOpen = open
          }),

        setSelectedSchedule: (schedule) =>
          set((state) => {
            state.selectedSchedule = schedule
          }),

        setSelectedRecord: (record) =>
          set((state) => {
            state.selectedRecord = record
          }),

        setRecordsPage: (page) =>
          set((state) => {
            state.recordsPage = page
          }),
      })),
      {
        name: "maintenance-storage",
        partialize: (state) => ({
          searchTerm: state.searchTerm,
          statusFilter: state.statusFilter,
          priorityFilter: state.priorityFilter,
          frequencyFilter: state.frequencyFilter,
        }),
      }
    ),
    { name: "maintenance-store" }
  )
)
