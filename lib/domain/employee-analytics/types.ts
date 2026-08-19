import type { Granularity } from '@/lib/domain/reports/periods';

/** The four activity streams `aggregateWorkHistory` merges (server/src/services/employeeService.ts:571). */
export const TASK_TYPES = ['ticket', 'maintenance', 'daily-log', 'safety-inspection'] as const;

export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_TYPE_LABEL: Record<TaskType, string> = {
  ticket: 'Tickets',
  maintenance: 'Maintenance',
  'daily-log': 'Daily Logs',
  'safety-inspection': 'Safety Inspections',
};

/**
 * A work-history row as Express returns it (`GET /api/employees/:id/work-history`).
 *
 * Only the fields this module reads are declared. `date` is when the item was assigned and
 * `completedDate` when the work finished; attribution prefers the latter — see `workRowDate`.
 */
export interface WorkRow {
  date: string;
  completedDate?: string;
  type: TaskType;
  status: string;
  title?: string;
  duration?: number;
  assetId?: string;
  assetName?: string;
}

export type BucketPoint = {
  key: string;
  label: string;
};

/**
 * Declared as type ALIASES, not interfaces, on purpose: the Recharts wrappers in
 * `components/reports/charts/report-charts.tsx` take `Array<Record<string, unknown>>`, and
 * TypeScript grants an implicit index signature to a type alias but never to an interface. Making
 * these interfaces means every chart call site needs a cast, which is how row shapes stop being
 * checked at all.
 */
export type ActivityPoint = BucketPoint & {
  total: number;
  ticket: number;
  maintenance: number;
  dailyLog: number;
  safetyInspection: number;
  /** Running total across the period — the second series of the composed trend chart. */
  cumulative: number;
};

export type CompletionPoint = BucketPoint & {
  total: number;
  completed: number;
  /** Percentage 0-100, or null when the bucket holds no rows — never a misleading 0%. */
  rate: number | null;
};

export interface TaskMixSlice {
  type: TaskType;
  label: string;
  count: number;
  /** Percentage of the period's activity. */
  share: number;
}

export interface AssetWorkloadRow {
  assetId: string;
  assetName: string;
  count: number;
  types: Record<TaskType, number>;
}

export interface EmployeeAnalyticsMetrics {
  /** Rows the period's buckets can hold. Equals the sum of `activity[].total` by construction. */
  totalActivities: number;
  /** Rows whose status is completed / resolved / closed. */
  tasksCompleted: number;
  /**
   * Share of this period's activity marked completed, as a percentage.
   *
   * This is what the UI used to call "Efficiency". It is a completion rate and nothing else — it
   * says how much of the assigned work is closed out, not how fast or how well it was done.
   * `null` when the period holds no activity, so an empty period cannot render as 0%.
   */
  completionRate: number | null;
  /**
   * Mean recorded duration in hours, or `null` when NO row in the period carries one.
   *
   * Null is not zero. Reports made the same distinction for Asset Uptime: an absence of
   * measurement is reported as "not recorded", never asserted as a value.
   */
  avgDurationHours: number | null;
  /** How many rows carried a duration — the honest denominator behind `avgDurationHours`. */
  durationSamples: number;
  /** Mean activity per bucket. Divided by the period's real bucket count, never a literal 12. */
  perBucketAverage: number;
  busiest: { label: string; count: number } | null;
  primaryTaskType: { type: TaskType; label: string; count: number } | null;
  lastActivity: string | null;
}

export interface EmployeeAnalyticsData {
  period: {
    label: string;
    granularity: Granularity;
    startDate: string;
    endDate: string;
    bucketCount: number;
  };
  metrics: EmployeeAnalyticsMetrics;
  activity: ActivityPoint[];
  completion: CompletionPoint[];
  taskMix: TaskMixSlice[];
  /** Completion rate per task type — the radar's four axes. */
  typeProfile: Array<{ type: TaskType; label: string; rate: number; count: number }>;
  assetWorkload: AssetWorkloadRow[];
}
