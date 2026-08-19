export interface SafetyInspectionSchedule {
  id: string
  _id?: string // MongoDB ObjectId field
  assetId: string
  assetName: string
  assetTag?: string
  assetType: string
  location: string
  department: string // Department responsible for this safety inspection
  title: string
  description?: string
  frequency: "daily" | "weekly" | "monthly" | "quarterly" | "half-yearly" | "annually" | "custom"
  customFrequencyDays?: number
  startDate: string
  nextDueDate: string
  lastCompletedDate?: string
  priority: "low" | "medium" | "high" | "critical"
  riskLevel: "low" | "medium" | "high" | "critical"
  estimatedDuration: number // in hours
  assignedInspector?: string
  safetyStandards: string[] // e.g., ["OSHA", "ISO45001", "Company Policy"]
  status: "active" | "inactive" | "completed" | "overdue"
  createdBy: string
  createdAt: string
  updatedAt: string
  checklistCategories: SafetyChecklistCategory[]
}

export interface SafetyChecklistCategory {
  id: string
  categoryName: string
  description?: string
  required: boolean
  weight: number // percentage weight for compliance scoring
  checklistItems: SafetyChecklistItem[]
}

export interface SafetyChecklistItem {
  id: string
  description: string
  safetyStandard?: string // which standard this relates to
  isRequired: boolean
  riskLevel: "low" | "medium" | "high" | "critical"
  notes?: string
  status: "pending" | "compliant" | "non_compliant" | "not_applicable" | "requires_attention"
}

export interface SafetyInspectionRecord {
  id: string
  _id?: string // MongoDB ObjectId field
  scheduleId: string
  assetId: string
  assetName: string
  department: string // Department responsible for this safety inspection record
  completedDate: string
  startTime: string
  endTime: string
  actualDuration: number // in hours
  inspector: string
  inspectorId: string
  
  // Enhanced employee tracking (similar to tickets and daily logs)
  assignedTo?: string // Employee ID assigned to this inspection
  assignedToName?: string // Employee name assigned to this inspection
  attendedBy?: string | string[] // Employee ID(s) who attended/participated
  attendedByName?: string | string[] // Employee name(s) who attended/participated
  attendedByDetails?: Array<{
    id: string
    name: string
    role: string
    department: string
  }> // Detailed info for multiple attendees
  createdBy?: string // Employee ID who created the record
  createdByName?: string // Employee name who created the record
  
  status: "completed" | "partially_completed" | "failed" | "in_progress"
  overallComplianceScore: number // 0-100 percentage
  complianceStatus: "compliant" | "non_compliant" | "requires_attention"
  notes?: string
  reasonForDue?: string
  categoryResults: SafetyChecklistCategoryRecord[]
  violations: SafetyViolation[]
  images?: string[]
  adminVerified: boolean
  adminVerifiedBy?: string
  adminVerifiedByName?: string
  adminVerifiedAt?: string
  adminNotes?: string
  correctiveActionsRequired: boolean
  nextScheduledDate?: string
  createdAt: string
  updatedAt: string
}

export interface SafetyChecklistCategoryRecord {
  categoryId: string
  categoryName: string
  checklistItems: SafetyChecklistRecord[]
  categoryComplianceScore: number // 0-100 percentage
  weight: number
  timeSpent: number // in minutes
}

export interface SafetyChecklistRecord {
  itemId: string
  description: string
  safetyStandard?: string
  completed: boolean
  status: "compliant" | "non_compliant" | "not_applicable" | "requires_attention"
  riskLevel: "low" | "medium" | "high" | "critical"
  notes?: string
  correctiveAction?: string
  images?: string[]
}

export interface SafetyViolation {
  id: string
  description: string
  riskLevel: "low" | "medium" | "high" | "critical"
  safetyStandard?: string
  location: string
  correctiveAction: string
  priority: "immediate" | "urgent" | "moderate" | "low"
  assignedTo?: string
  dueDate?: string
  status: "open" | "in_progress" | "resolved" | "closed"
  images?: string[]
}

export interface SafetyInspectionStats {
  totalSchedules: number
  activeSchedules: number
  overdueSchedules: number
  completedThisMonth: number
  pendingVerification: number
  averageComplianceScore: number
  openViolations: number
  criticalViolations: number
  averageInspectionTime: number
  complianceRate: number // percentage
}

export interface SafetyInspectionPagination {
  currentPage: number
  totalPages: number
  totalCount: number
  hasNext: boolean
  hasPrev: boolean
}

export interface SafetyInspectionState {
  schedules: SafetyInspectionSchedule[]
  records: SafetyInspectionRecord[]
  filteredSchedules: SafetyInspectionSchedule[]
  filteredRecords: SafetyInspectionRecord[]
  searchTerm: string
  statusFilter: string
  priorityFilter: string
  riskLevelFilter: string
  frequencyFilter: string
  complianceFilter: string
  isLoading: boolean
  isScheduleDialogOpen: boolean
  isRecordDialogOpen: boolean
  selectedSchedule: SafetyInspectionSchedule | null
  selectedRecord: SafetyInspectionRecord | null
  stats: SafetyInspectionStats
  pagination: SafetyInspectionPagination

  // Actions
  setSchedules: (schedules: SafetyInspectionSchedule[]) => void
  setRecords: (records: SafetyInspectionRecord[]) => void
  addSchedule: (schedule: Omit<SafetyInspectionSchedule, "id" | "createdAt" | "updatedAt" | "nextDueDate">) => Promise<void>
  updateSchedule: (id: string, updates: Partial<SafetyInspectionSchedule>) => Promise<void>
  deleteSchedule: (id: string) => Promise<void>
  addRecord: (record: Omit<SafetyInspectionRecord, "id" | "createdAt" | "updatedAt">) => Promise<void>
  updateRecord: (id: string, updates: Partial<SafetyInspectionRecord>) => Promise<void>
  verifyRecord: (id: string, adminNotes?: string, adminVerifiedBy?: string) => Promise<void>
  setSearchTerm: (term: string) => void
  setStatusFilter: (status: string) => void
  setPriorityFilter: (priority: string) => void
  setRiskLevelFilter: (riskLevel: string) => void
  setFrequencyFilter: (frequency: string) => void
  setComplianceFilter: (compliance: string) => void
  setLoading: (loading: boolean) => void
  setScheduleDialogOpen: (open: boolean) => void
  setRecordDialogOpen: (open: boolean) => void
  setSelectedSchedule: (schedule: SafetyInspectionSchedule | null) => void
  setSelectedRecord: (record: SafetyInspectionRecord | null) => void
  setCurrentPage: (page: number) => void
  filterSchedules: () => void
  filterRecords: () => void
  fetchSchedules: (filters?: any) => Promise<void>
  refreshSchedules: () => Promise<void>
  fetchAllSchedulesForReport: (filters?: any) => Promise<SafetyInspectionSchedule[]>
  fetchRecords: () => Promise<void>
  fetchStats: () => Promise<void>
  calculateStats: () => void
  initialize: () => Promise<void>
} 