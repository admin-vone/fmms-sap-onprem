import type { MaintenanceRecord, MaintenanceSchedule } from '@/types/maintenance';

/**
 * The maintenance list filters. Pure: rows in, rows out.
 *
 * Moved verbatim out of `stores/maintenance-store.ts`, where they lived inside immer `set()`
 * recipes. Deriving the filtered list in the consumer (a `useMemo`) instead of storing it means the
 * nested-`set()` clobbering that plagued the store cannot happen at all.
 */

export interface ScheduleFilters {
  searchTerm: string;
  statusFilter: string;
  priorityFilter: string;
  frequencyFilter: string;
}

export interface RecordFilters {
  searchTerm: string;
  statusFilter: string;
  dateFilter: string;
}

export function filterSchedules(
  schedules: MaintenanceSchedule[],
  { searchTerm, statusFilter, priorityFilter, frequencyFilter }: ScheduleFilters
): MaintenanceSchedule[] {
  const term = searchTerm.toLowerCase();
  const now = new Date();

  let filtered = schedules.filter(
    (schedule) =>
      schedule.title.toLowerCase().includes(term) ||
      schedule.description?.toLowerCase().includes(term) ||
      schedule.assetName.toLowerCase().includes(term) ||
      schedule.assetTag?.toLowerCase().includes(term) ||
      schedule.location.toLowerCase().includes(term) ||
      schedule.assignedTechnician?.toLowerCase().includes(term)
  );

  if (statusFilter !== 'all') {
    filtered = filtered.filter((schedule) => {
      // An active schedule past its due date reads as "overdue", even though it is stored as active.
      const isOverdue = new Date(schedule.nextDueDate) < now;
      const actualStatus = isOverdue && schedule.status === 'active' ? 'overdue' : schedule.status;

      return actualStatus === statusFilter;
    });
  }

  if (priorityFilter !== 'all') {
    filtered = filtered.filter((schedule) => schedule.priority === priorityFilter);
  }

  if (frequencyFilter !== 'all') {
    filtered = filtered.filter((schedule) => schedule.frequency === frequencyFilter);
  }

  return filtered;
}

export function filterRecords(
  records: MaintenanceRecord[],
  { searchTerm, statusFilter, dateFilter }: RecordFilters
): MaintenanceRecord[] {
  const term = searchTerm.toLowerCase();

  let filtered = records.filter(
    (record) =>
      record.assetName.toLowerCase().includes(term) ||
      record.technician.toLowerCase().includes(term) ||
      record.notes?.toLowerCase().includes(term)
  );

  if (statusFilter !== 'all') {
    if (statusFilter === 'verified') {
      filtered = filtered.filter((record) => record.adminVerified);
    } else if (statusFilter === 'pending') {
      filtered = filtered.filter((record) => !record.adminVerified);
    } else {
      filtered = filtered.filter((record) => record.status === statusFilter);
    }
  }

  // The date filter is ALSO applied server-side (see buildRecordParams). This second pass is kept
  // because it was there before: it narrows whatever page the server returned.
  if (dateFilter !== 'all') {
    const now = new Date();
    let cutoffDate: Date;

    switch (dateFilter) {
      case 'yesterday':
        cutoffDate = new Date(now);
        cutoffDate.setDate(cutoffDate.getDate() - 1);
        cutoffDate.setHours(0, 0, 0, 0);
        filtered = filtered.filter((record) => {
          const recordDate = new Date(record.completedDate);
          const nextDay = new Date(cutoffDate);
          nextDay.setDate(nextDay.getDate() + 1);
          return recordDate >= cutoffDate && recordDate < nextDay;
        });
        break;
      case '7days':
        cutoffDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        filtered = filtered.filter((record) => new Date(record.completedDate) >= cutoffDate);
        break;
      case '30days':
        cutoffDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        filtered = filtered.filter((record) => new Date(record.completedDate) >= cutoffDate);
        break;
      case '2months':
        cutoffDate = new Date(now);
        cutoffDate.setMonth(cutoffDate.getMonth() - 2);
        filtered = filtered.filter((record) => new Date(record.completedDate) >= cutoffDate);
        break;
      case '6months':
        cutoffDate = new Date(now);
        cutoffDate.setMonth(cutoffDate.getMonth() - 6);
        filtered = filtered.filter((record) => new Date(record.completedDate) >= cutoffDate);
        break;
      case '1year':
        cutoffDate = new Date(now);
        cutoffDate.setFullYear(cutoffDate.getFullYear() - 1);
        filtered = filtered.filter((record) => new Date(record.completedDate) >= cutoffDate);
        break;
      default:
        break;
    }
  }

  return filtered;
}

/**
 * The stats the store computed locally when the API's own stats call failed.
 * Kept as the fallback it always was.
 */
export function calculateStats(schedules: MaintenanceSchedule[], records: MaintenanceRecord[]) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const overdueCount = schedules.filter((s) => {
    const isOverdue = new Date(s.nextDueDate) < now;
    return s.status === 'overdue' || (s.status === 'active' && isOverdue);
  }).length;

  return {
    totalSchedules: schedules.length,
    activeSchedules: schedules.filter((s) => s.status === 'active').length,
    overdueSchedules: overdueCount,
    completedThisMonth: records.filter(
      (r) => new Date(r.completedDate) >= monthStart && r.status === 'completed'
    ).length,
    pendingVerification: records.filter((r) => !r.adminVerified).length,
    averageCompletionTime:
      records.length > 0
        ? records.reduce((sum, r) => sum + r.actualDuration, 0) / records.length
        : 0,
    assetUptime: 95.5,
  };
}
