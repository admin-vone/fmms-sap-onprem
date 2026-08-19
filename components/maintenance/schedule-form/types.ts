/**
 * Shared shape for the maintenance-schedule form's extracted sections (P8 god-file split).
 * Structurally identical to the `FormData` type declared inside
 * components/maintenance/maintenance-schedule-form.tsx, so the parent's state passes through by
 * structural typing without changing that local declaration.
 */
export interface ScheduleFormData {
  assetId: string
  department: string
  location: string
  title: "preventive" | "normal" | "routine"
  description: string
  frequency: "daily" | "weekly" | "monthly" | "quarterly" | "half-yearly" | "annually" | "custom"
  customFrequencyDays: number
  startDate: string
  nextDueDate: string
  priority: "low" | "medium" | "high" | "critical"
  estimatedDuration: number | ''
  assignedInspector: string
  isOpenTicket: boolean
  assignedDepartment: string
  assignedUsers: string[]
}
