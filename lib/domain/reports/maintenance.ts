/**
 * Pure report analytics — records in, chart data out. Lifted VERBATIM out of
 * app/api/reports/route.ts, which was 1,252 lines with exactly ONE export (GET), so none of
 * this — MTBF, uptime, completion rate, cost trend — could be imported or tested by anything.
 * No I/O, no next/server, no Mongoose: this layer imports nothing from the app.
 */

import type { Period } from './periods'
import { withinPeriod } from './periods'
import { calculateMTBF } from './charts'

export function generateMaintenanceReport(maintenanceData: any, schedulesData: any, period: Period) {
  const records = withinPeriod(maintenanceData?.records || [], period);
  // Schedules are forward-looking (the "upcoming" list below); scoping them to a past window would
  // empty it. They are filtered by their own next-due date instead.
  const schedules = (schedulesData?.schedules || maintenanceData?.schedules || []);

  // Maintenance metrics from real data
  const completedRecords = records.filter((r: any) => r.status === 'completed');
  const inProgressRecords = records.filter((r: any) => r.status === 'in-progress' || r.status === 'in_progress');
  /*
   * OVERDUE IS A PROPERTY OF SCHEDULES, NOT OF RECORDS.
   *
   * This used to read `records.filter(r => r.status === 'overdue' || (r.scheduledDate && ...))`
   * and was structurally incapable of returning anything but zero: maintenance records carry
   * `completed | failed | partially_completed` — `overdue` is not in that enum — and NOT ONE of
   * them has a `scheduledDate` field at all. Both branches were permanently false, so the Reports
   * tile read 0 while the maintenance module listed every schedule as OVERDUE.
   *
   * The rule below is the one the rest of the app already uses, copied rather than re-invented:
   * `maintenance-schedule-table.tsx:112` (isOverdue) and `maintenance-overall-report.tsx:62`
   * (getOverdueSchedules). Like both of those it keys on the date alone and does not exclude any
   * status — so the count matches what a user counts on screen.
   */
  const dueDateOf = (s: any) => {
    const raw = s?.nextDueDate ?? s?.nextMaintenanceDate ?? s?.scheduledDate;
    if (!raw) return null;
    const d = new Date(raw);
    // `new Date(undefined)` is Invalid Date and `new Date(0)` is 1970 — the old `|| 0` fallback in
    // the sort below made an undated schedule the MOST overdue row in the list.
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const overdueSchedules = schedules.filter((s: any) => {
    const d = dueDateOf(s);
    return d !== null && d < new Date();
  });

  const avgDuration = completedRecords.length > 0
    ? completedRecords.reduce((sum: number, r: any) => sum + (r.actualDuration || 0), 0) / completedRecords.length
    : 0;

  // MTTR: mean actual duration of completed repairs. With no completed records there is no MTTR —
  // this used to report 4.2 hours, an invented figure, on an empty maintenance history.
  const mttr = avgDuration;

  // MTBF: from schedule frequencies
  const mtbf = calculateMTBF(schedules);

  // Issue 7 Fix: Compute availability and reliability from real data
  const totalWorkOrders = records.length;
  const availability = totalWorkOrders > 0
    ? Math.round((completedRecords.length / totalWorkOrders) * 100 * 10) / 10
    : 0;
  // Reliability = non-breakdown completions / all completions
  const nonBreakdown = completedRecords.filter((r: any) =>
    r.maintenanceType !== 'corrective' && r.maintenanceType !== 'breakdown'
  ).length;
  const reliability = completedRecords.length > 0
    ? Math.round((nonBreakdown / completedRecords.length) * 100 * 10) / 10
    : 0;

  const maintenanceMetricsData = [
    { name: 'MTTR (hrs)', value: Math.round(mttr * 10) / 10, fill: '#8b5cf6' },
    { name: 'MTBF (hrs)', value: Math.round(mtbf), fill: '#06b6d4' },
    { name: 'Completion%', value: availability, fill: '#10b981' },
    { name: 'Reliability%', value: reliability, fill: '#f59e0b' }
  ];

  /*
   * The schedules panel: OVERDUE FIRST, then the next 14 days.
   *
   * It used to list only the forward 14 days, which on real data was empty — every schedule was
   * already late — so the page showed "No maintenance is scheduled in the next 14 days" beside a
   * count of overdue work. Read together that says "all clear" when the opposite is true. The
   * overdue rows are the actionable ones, so they lead, most-overdue first.
   */
  const now = new Date();
  const fourteenDaysLater = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const upcomingSchedules = schedules
    .filter((s: any) => {
      const nextDate = dueDateOf(s);
      return nextDate !== null && nextDate <= fourteenDaysLater;
    })
    .sort((a: any, b: any) => dueDateOf(a)!.getTime() - dueDateOf(b)!.getTime())
    .slice(0, 6)
    .map((s: any) => {
      const nextDate = dueDateOf(s)!;
      const daysUntil = Math.ceil((nextDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      return {
        id: s._id?.toString() || s.id || '',
        title: s.title || s.description || 'Scheduled Maintenance',
        assetName: s.assetName || s.equipmentName || 'Unknown Asset',
        location: s.location || s.department || '',
        scheduledDate: nextDate.toISOString(),
        daysUntil,
        frequency: s.frequency || 'one-time',
        priority: s.priority || 'medium'
      };
    });

  return {
    metrics: maintenanceMetricsData,
    totalWorkOrders: records.length,
    completedWorkOrders: completedRecords.length,
    inProgressWorkOrders: inProgressRecords.length,
    // Named for what it counts. The old key was `overdueWorkOrders`, and reading "work orders"
    // is what sent the calculation to the records collection in the first place.
    overdueSchedules: overdueSchedules.length,
    // Counted separately from `upcomingSchedules`, which now also carries the overdue rows —
    // taking its length would silently fold overdue work into a "due soon" figure.
    dueSoonSchedules: schedules.filter((s: any) => {
      const d = dueDateOf(s);
      return d !== null && d >= now && d <= fourteenDaysLater;
    }).length,
    averageDuration: Math.round(avgDuration * 10) / 10,
    upcomingSchedules
  };
}
