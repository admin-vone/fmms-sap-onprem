import { bucketIndexFor, type Period } from '@/lib/domain/reports/periods';
import {
  TASK_TYPES,
  TASK_TYPE_LABEL,
  type ActivityPoint,
  type AssetWorkloadRow,
  type CompletionPoint,
  type EmployeeAnalyticsData,
  type TaskMixSlice,
  type TaskType,
  type WorkRow,
} from './types';

export * from './types';

/**
 * Employee analytics, derived from one period definition.
 *
 * WHY THIS MODULE EXISTS. The employee analytics feature used to compute its windows in four
 * places, each with a different answer:
 *
 *   server/src/services/employeeService.ts:899  getPerformanceTrends       6 months, hardcoded
 *   server/src/services/employeeService.ts:842  getMonthlyActivityData    12 months, hardcoded
 *   components/employees/employee-analytics-charts.tsx                    `.slice(-12)`
 *   server/src/services/employeeService.ts:774  averageTasksPerMonth      divided by literal 12
 *
 * So a headline could count rows that no chart bucket held, a chart captioned "recent 12 months"
 * could be drawing six, and an employee three months into the job had their output divided by
 * twelve. Reports had the identical defect and it was fixed structurally rather than locally: one
 * `buildPeriod()` defines the buckets and the fetch window is derived FROM them, leaving no second
 * definition to drift. This module consumes that same `Period` and defines no date maths of its own.
 *
 * THE INVARIANT, and the reason this is testable: every row is bucketed exactly once, up front, and
 * every figure below — headline and series alike — is derived from that one bucketed set. So
 * `metrics.totalActivities` always equals the sum of `activity[].total`. That equality is check #1
 * of the probe, and it fails on the old code.
 */

/** Statuses that count as done. Deliberately identical to the set the old code used
 *  (`employeeService.ts:717`), so renaming the metric does not silently move the number. */
const COMPLETED_STATUSES = new Set(['completed', 'resolved', 'closed']);

const isCompleted = (row: WorkRow): boolean =>
  COMPLETED_STATUSES.has(String(row.status ?? '').toLowerCase());

/**
 * The date a work item is attributed to.
 *
 * `completedDate` wins over `date` because `date` is when the item was ASSIGNED: attributing a
 * January assignment closed in March to January puts the work in a bucket the operator was not
 * working in. This is the same precedence `recordDate` applies in the Reports module; it is not
 * reused directly because that helper reads `completedDate|transactionDate|loggedDateTime|createdAt`
 * and a work-history row carries none of the last three.
 */
function workRowDate(row: WorkRow): Date | null {
  const raw = row?.completedDate || row?.date;
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

/** A rate as a whole percentage, or null when there is nothing to take a rate of. */
function rateOf(completed: number, total: number): number | null {
  return total > 0 ? Math.round((completed / total) * 100) : null;
}

function emptyTypeTally(): Record<TaskType, number> {
  return { ticket: 0, maintenance: 0, 'daily-log': 0, 'safety-inspection': 0 };
}

export function buildEmployeeAnalytics(rows: WorkRow[], period: Period): EmployeeAnalyticsData {
  const buckets = period.buckets;

  // ── The single bucketing pass. Everything below reads `placed`, never `rows`. ──────────────
  const placed: Array<{ row: WorkRow; bucket: number }> = [];
  for (const row of rows ?? []) {
    if (!row || !TASK_TYPES.includes(row.type)) continue;
    const index = bucketIndexFor(buckets, workRowDate(row));
    if (index >= 0) placed.push({ row, bucket: index });
  }

  const activity: ActivityPoint[] = buckets.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    total: 0,
    ticket: 0,
    maintenance: 0,
    dailyLog: 0,
    safetyInspection: 0,
    cumulative: 0,
  }));

  const completion: CompletionPoint[] = buckets.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    total: 0,
    completed: 0,
    rate: null,
  }));

  const typeTotals = emptyTypeTally();
  const typeCompleted = emptyTypeTally();
  const assets = new Map<string, AssetWorkloadRow>();

  let tasksCompleted = 0;
  let durationTotal = 0;
  let durationSamples = 0;
  let lastActivity: number | null = null;

  for (const { row, bucket } of placed) {
    const point = activity[bucket]!;
    const done = completion[bucket]!;

    point.total += 1;
    done.total += 1;

    switch (row.type) {
      case 'ticket':
        point.ticket += 1;
        break;
      case 'maintenance':
        point.maintenance += 1;
        break;
      case 'daily-log':
        point.dailyLog += 1;
        break;
      case 'safety-inspection':
        point.safetyInspection += 1;
        break;
    }

    typeTotals[row.type] += 1;

    if (isCompleted(row)) {
      tasksCompleted += 1;
      done.completed += 1;
      typeCompleted[row.type] += 1;
    }

    // A duration of 0 is a recorded zero and must not be mistaken for an absent field, which is why
    // this tests the type rather than truthiness. `durationSamples` stays the honest denominator.
    if (typeof row.duration === 'number' && Number.isFinite(row.duration) && row.duration >= 0) {
      durationTotal += row.duration;
      durationSamples += 1;
    }

    if (row.assetId && row.assetName) {
      let entry = assets.get(row.assetId);
      if (!entry) {
        entry = { assetId: row.assetId, assetName: row.assetName, count: 0, types: emptyTypeTally() };
        assets.set(row.assetId, entry);
      }
      entry.count += 1;
      entry.types[row.type] += 1;
    }

    const at = workRowDate(row)?.getTime() ?? null;
    if (at !== null && (lastActivity === null || at > lastActivity)) lastActivity = at;
  }

  let running = 0;
  for (const point of activity) {
    running += point.total;
    point.cumulative = running;
  }

  for (const point of completion) {
    point.rate = rateOf(point.completed, point.total);
  }

  const totalActivities = placed.length;

  const taskMix: TaskMixSlice[] = TASK_TYPES.map((type) => ({
    type,
    label: TASK_TYPE_LABEL[type],
    count: typeTotals[type],
    share: totalActivities > 0 ? Math.round((typeTotals[type] / totalActivities) * 100) : 0,
  })).filter((slice) => slice.count > 0);

  const typeProfile = TASK_TYPES.map((type) => ({
    type,
    label: TASK_TYPE_LABEL[type],
    count: typeTotals[type],
    // A type the employee never touched scores 0 rather than null: the radar needs a closed shape,
    // and "no work of this kind" is genuinely a zero on a coverage profile.
    rate: typeTotals[type] > 0 ? Math.round((typeCompleted[type] / typeTotals[type]) * 100) : 0,
  }));

  const busiest = activity.reduce<{ label: string; count: number } | null>(
    (max, point) => (point.total > 0 && (!max || point.total > max.count) ? { label: point.label, count: point.total } : max),
    null,
  );

  const primary = taskMix.reduce<TaskMixSlice | null>(
    (max, slice) => (!max || slice.count > max.count ? slice : max),
    null,
  );

  return {
    period: {
      label: period.label,
      granularity: period.granularity,
      startDate: period.startDate,
      endDate: period.endDate,
      bucketCount: buckets.length,
    },
    metrics: {
      totalActivities,
      tasksCompleted,
      completionRate: rateOf(tasksCompleted, totalActivities),
      avgDurationHours: durationSamples > 0 ? round1(durationTotal / durationSamples) : null,
      durationSamples,
      perBucketAverage: buckets.length > 0 ? round1(totalActivities / buckets.length) : 0,
      busiest,
      primaryTaskType: primary ? { type: primary.type, label: primary.label, count: primary.count } : null,
      lastActivity: lastActivity !== null ? new Date(lastActivity).toISOString() : null,
    },
    activity,
    completion,
    taskMix,
    typeProfile,
    assetWorkload: [...assets.values()].sort((a, b) => b.count - a.count),
  };
}
