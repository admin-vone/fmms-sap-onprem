import type {
  SafetyInspectionRecord,
  SafetyInspectionSchedule,
  SafetyInspectionStats,
} from '@/types/safety-inspection';

/**
 * Safety-inspection list filters and stats. Pure: rows in, rows out.
 *
 * Moved verbatim out of `stores/safety-inspection-store.ts`. These run on TOP of the server-side
 * filtering the list endpoint already does (the same terms are sent as query params) — that
 * belt-and-braces double filter is pre-existing and preserved.
 */

export interface ScheduleFilters {
  searchTerm: string;
  statusFilter: string;
  priorityFilter: string;
  riskLevelFilter: string;
  frequencyFilter: string;
}

export interface RecordFilters {
  searchTerm: string;
  statusFilter: string;
  complianceFilter: string;
}

/**
 * An `active` schedule past its due date reads as `overdue`. The backend stores it as active, so the
 * status is derived here before any status filter is applied — otherwise filtering by "overdue"
 * would return nothing.
 */
export function withDerivedStatus(schedules: SafetyInspectionSchedule[]): SafetyInspectionSchedule[] {
  const now = new Date();

  return schedules.map((schedule) =>
    schedule.status === 'active' && new Date(schedule.nextDueDate) < now
      ? { ...schedule, status: 'overdue' as const }
      : schedule
  );
}

export function filterSchedules(
  schedules: SafetyInspectionSchedule[],
  { searchTerm, statusFilter, priorityFilter, riskLevelFilter, frequencyFilter }: ScheduleFilters
): SafetyInspectionSchedule[] {
  let filtered = withDerivedStatus(schedules);

  if (searchTerm) {
    const search = searchTerm.toLowerCase();
    filtered = filtered.filter(
      (schedule) =>
        schedule.title.toLowerCase().includes(search) ||
        schedule.assetName.toLowerCase().includes(search) ||
        schedule.location.toLowerCase().includes(search) ||
        schedule.assignedInspector?.toLowerCase().includes(search) ||
        schedule.safetyStandards.some((standard) => standard.toLowerCase().includes(search))
    );
  }

  if (statusFilter && statusFilter !== 'all') {
    filtered = filtered.filter((schedule) => schedule.status === statusFilter);
  }

  if (priorityFilter && priorityFilter !== 'all') {
    filtered = filtered.filter((schedule) => schedule.priority === priorityFilter);
  }

  if (riskLevelFilter && riskLevelFilter !== 'all') {
    filtered = filtered.filter((schedule) => schedule.riskLevel === riskLevelFilter);
  }

  if (frequencyFilter && frequencyFilter !== 'all') {
    filtered = filtered.filter((schedule) => schedule.frequency === frequencyFilter);
  }

  return filtered;
}

export function filterRecords(
  records: SafetyInspectionRecord[],
  { searchTerm, statusFilter, complianceFilter }: RecordFilters
): SafetyInspectionRecord[] {
  let filtered = [...records];

  if (searchTerm) {
    const search = searchTerm.toLowerCase();
    filtered = filtered.filter(
      (record) =>
        record.assetName.toLowerCase().includes(search) ||
        record.inspector.toLowerCase().includes(search) ||
        record.notes?.toLowerCase().includes(search)
    );
  }

  if (statusFilter && statusFilter !== 'all') {
    filtered = filtered.filter((record) => record.status === statusFilter);
  }

  if (complianceFilter && complianceFilter !== 'all') {
    filtered = filtered.filter((record) => record.complianceStatus === complianceFilter);
  }

  return filtered;
}

/** The local stats calculation — the fallback used when the stats endpoint fails. */
export function calculateStats(
  schedules: SafetyInspectionSchedule[],
  records: SafetyInspectionRecord[]
): SafetyInspectionStats {
  const now = new Date();
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const completedRecords = records.filter((r) => r.status === 'completed');

  const averageComplianceScore =
    completedRecords.length > 0
      ? completedRecords.reduce((sum, r) => sum + r.overallComplianceScore, 0) / completedRecords.length
      : 0;

  const openViolations = records.reduce(
    (sum, r) => sum + r.violations.filter((v) => v.status === 'open' || v.status === 'in_progress').length,
    0
  );

  const criticalViolations = records.reduce(
    (sum, r) =>
      sum +
      r.violations.filter(
        (v) => v.riskLevel === 'critical' && (v.status === 'open' || v.status === 'in_progress')
      ).length,
    0
  );

  const averageInspectionTime =
    completedRecords.length > 0
      ? completedRecords.reduce((sum, r) => sum + r.actualDuration, 0) / completedRecords.length
      : 0;

  const complianceRate =
    completedRecords.length > 0
      ? (completedRecords.filter((r) => r.complianceStatus === 'compliant').length / completedRecords.length) * 100
      : 0;

  return {
    totalSchedules: schedules.length,
    activeSchedules: schedules.filter((s) => s.status === 'active').length,
    overdueSchedules: schedules.filter((s) => s.status === 'overdue').length,
    completedThisMonth: records.filter(
      (r) => new Date(r.completedDate) >= thisMonth && r.status === 'completed'
    ).length,
    pendingVerification: records.filter((r) => r.status === 'completed' && !r.adminVerified).length,
    averageComplianceScore: Math.round(averageComplianceScore),
    openViolations,
    criticalViolations,
    averageInspectionTime: Math.round(averageInspectionTime * 10) / 10,
    complianceRate: Math.round(complianceRate),
  };
}
