import { create } from 'zustand'
import type { SafetyInspectionRecord, SafetyInspectionSchedule } from '@/types/safety-inspection'

/**
 * UI STATE ONLY.
 *
 * Schedules, records and stats come from React Query (`hooks/use-safety-inspection.ts`); the filtered
 * lists are derived in the consumer with `useMemo` (`lib/domain/safety-inspection/filters.ts`).
 *
 * What used to live here as well: the server data, a duplicate client-side filter of terms the API
 * was ALREADY filtering on, and a fallback that painted 26 fabricated sample inspections onto the
 * screen whenever the API failed. All gone.
 */
export interface SafetyInspectionUIState {
  searchTerm: string
  statusFilter: string
  priorityFilter: string
  riskLevelFilter: string
  frequencyFilter: string
  complianceFilter: string

  currentPage: number

  isScheduleDialogOpen: boolean
  isRecordDialogOpen: boolean
  selectedSchedule: SafetyInspectionSchedule | null
  selectedRecord: SafetyInspectionRecord | null

  setSearchTerm: (term: string) => void
  setStatusFilter: (status: string) => void
  setPriorityFilter: (priority: string) => void
  setRiskLevelFilter: (riskLevel: string) => void
  setFrequencyFilter: (frequency: string) => void
  setComplianceFilter: (compliance: string) => void

  setCurrentPage: (page: number) => void

  setScheduleDialogOpen: (open: boolean) => void
  setRecordDialogOpen: (open: boolean) => void
  setSelectedSchedule: (schedule: SafetyInspectionSchedule | null) => void
  setSelectedRecord: (record: SafetyInspectionRecord | null) => void

  clearFilters: () => void
}

const DEFAULT_FILTERS = {
  searchTerm: '',
  statusFilter: 'all',
  priorityFilter: 'all',
  riskLevelFilter: 'all',
  frequencyFilter: 'all',
  complianceFilter: 'all',
  currentPage: 1,
}

export const useSafetyInspectionStore = create<SafetyInspectionUIState>((set) => ({
  ...DEFAULT_FILTERS,

  isScheduleDialogOpen: false,
  isRecordDialogOpen: false,
  selectedSchedule: null,
  selectedRecord: null,

  // Every filter change resets to page 1 — otherwise a narrower result set leaves you stranded on a
  // page that no longer exists.
  setSearchTerm: (term) => set({ searchTerm: term, currentPage: 1 }),
  setStatusFilter: (status) => set({ statusFilter: status, currentPage: 1 }),
  setPriorityFilter: (priority) => set({ priorityFilter: priority, currentPage: 1 }),
  setRiskLevelFilter: (riskLevel) => set({ riskLevelFilter: riskLevel, currentPage: 1 }),
  setFrequencyFilter: (frequency) => set({ frequencyFilter: frequency, currentPage: 1 }),
  setComplianceFilter: (compliance) => set({ complianceFilter: compliance, currentPage: 1 }),

  setCurrentPage: (page) => set({ currentPage: page }),

  setScheduleDialogOpen: (open) => set({ isScheduleDialogOpen: open }),
  setRecordDialogOpen: (open) => set({ isRecordDialogOpen: open }),
  setSelectedSchedule: (schedule) => set({ selectedSchedule: schedule }),
  setSelectedRecord: (record) => set({ selectedRecord: record }),

  clearFilters: () => set({ ...DEFAULT_FILTERS }),
}))
