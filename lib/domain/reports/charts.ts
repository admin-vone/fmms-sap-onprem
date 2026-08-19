/**
 * Pure report analytics — rows in, chart series out. No I/O, no next/server, no Mongoose.
 *
 * EVERY series is bucketed by `Period` (./periods). Each function here used to carry its OWN
 * `diffInDays` ladder deciding what a bucket was, five near-identical copies of it, and none of them
 * agreed with the window the rows were actually fetched for — which is how the page came to show
 * Maintenance Costs $5,390 above a Cost Trend reading 0 in every month. There is now one ladder, in
 * `buildPeriod`, and these functions only fill the buckets they are handed.
 *
 * The cost and downtime helpers below are exported for the same reason: the headline totals in
 * ./overview must be computed with the SAME arithmetic as the series, or the two disagree on screen.
 * Do not inline a second copy of a formula that lives here.
 */

import type { Bucket, Period } from './periods'
import { bucketIndexFor, recordDate } from './periods'
import { getMaintenanceTypeColor } from './colors'

/** Assumed labour rate. Was a bare `* 50` repeated at four call sites with two different formulas. */
export const LABOUR_RATE_PER_HOUR = 50

/** Hours a record consumed. Falls back to the estimate so a record in progress still carries cost. */
export function labourHours(record: any): number {
  const hours = record?.actualDuration ?? record?.estimatedDuration ?? 0
  return typeof hours === 'number' && Number.isFinite(hours) && hours > 0 ? hours : 0
}

export function partsCost(record: any): number {
  if (!Array.isArray(record?.partsStatus)) return 0
  return record.partsStatus.reduce((sum: number, part: any) => {
    const cost = part?.cost
    return sum + (typeof cost === 'number' && Number.isFinite(cost) ? cost : 0)
  }, 0)
}

export function labourCost(record: any): number {
  return labourHours(record) * LABOUR_RATE_PER_HOUR
}

/** The one definition of what a maintenance record costs. */
export function recordCost(record: any): number {
  return partsCost(record) + labourCost(record)
}

/** Downtime a record represents. Only work that actually happened takes an asset out of service. */
export function downtimeHours(record: any): number {
  const hours = record?.actualDuration
  return typeof hours === 'number' && Number.isFinite(hours) && hours > 0 ? hours : 0
}

/**
 * Is downtime being CAPTURED at all in this set of records?
 *
 * Availability is `1 - downtime / capacity`, so a fleet whose technicians never fill in
 * `actualDuration` scores a confident 100% — indistinguishable from a fleet that genuinely never
 * broke. On TYJ's own data that is exactly what happens, and "100% available" is a very different
 * claim to put in front of a client than "nobody logged how long the work took".
 *
 * The consumer uses this to say which of the two it is, instead of printing a number for both.
 */
export function hasDowntimeData(records: any[]): boolean {
  return records.some((r) => downtimeHours(r) > 0)
}

const isCompleted = (row: any) => row?.status === 'completed'

/** Distribute rows into the period's buckets, dropping anything outside it. */
function groupIntoBuckets<T>(rows: T[], period: Period): T[][] {
  const groups: T[][] = period.buckets.map(() => [])
  for (const row of rows) {
    const index = bucketIndexFor(period.buckets, recordDate(row))
    if (index >= 0) groups[index]!.push(row)
  }
  return groups
}

/**
 * Maintenance spend per bucket.
 * `month` is the series key regardless of granularity — every consumer already reads that name.
 */
export function generateCostTrendData(records: any[], period: Period): Array<{ month: string; cost: number }> {
  return groupIntoBuckets(records, period).map((rows, i) => ({
    month: period.buckets[i]!.label,
    cost: Math.round(rows.reduce((sum, r) => sum + recordCost(r), 0)),
  }))
}

/** Share of tickets + maintenance records completed, per bucket. */
export function generateCompletionRateData(
  tickets: any[],
  records: any[],
  period: Period,
): Array<{ week: string; rate: number; completed: number; total: number }> {
  const ticketGroups = groupIntoBuckets(tickets, period)
  const recordGroups = groupIntoBuckets(records, period)

  return period.buckets.map((bucket, i) => {
    const items = [...ticketGroups[i]!, ...recordGroups[i]!]
    const completed = items.filter(isCompleted).length
    return {
      week: bucket.label,
      rate: items.length > 0 ? Math.round((completed / items.length) * 100) : 0,
      completed,
      total: items.length,
    }
  })
}

const BUCKET_HOURS = (bucket: Bucket) => (bucket.end.getTime() - bucket.start.getTime()) / 3_600_000

/**
 * Availability per bucket: the share of the fleet's available hours not lost to maintenance.
 *
 *     availability = 1 - (downtime hours in bucket / (asset count x bucket hours))
 *
 * WHY THIS REPLACED WHAT WAS HERE. The previous version took ONE global figure
 * (operational assets / total assets) and repeated it into every bucket, then subtracted an
 * invented per-record coefficient — 1.2, 0.8, 0.3 or 0.1 "impact" depending on which branch ran.
 * That is why Asset Uptime drew as a flat rectangle: the shape was a constant and the only variation
 * was a made-up multiplier. An asset row carries only its PRESENT status, so per-period history
 * cannot be recovered from it; recorded downtime is the one real time-varying signal in this data.
 *
 * A bucket with no recorded downtime is 100% — that is a true statement about the data ("nothing was
 * logged as out of service"), not a fabrication. The snapshot measure (how many assets are
 * operational right now) is still reported separately by ./assets; the two answer different
 * questions and must not be conflated.
 */
export function generateUptimeData(
  assets: any[],
  maintenanceRecords: any[],
  period: Period,
): Array<{ day: string; uptime: number }> {
  // No assets means availability is UNDEFINED, not 100%. With an empty fleet the formula divides
  // zero downtime by a fabricated capacity of one asset and reports a perfect score — which is what
  // a department with no assets yet was shown. An empty series renders the "no data" state instead.
  if (assets.length === 0) return []
  const assetCount = assets.length
  const groups = groupIntoBuckets(maintenanceRecords, period)

  return period.buckets.map((bucket, i) => ({
    day: bucket.label,
    uptime: Math.round(availabilityFor(groups[i]!, assetCount, BUCKET_HOURS(bucket)) * 10) / 10,
  }))
}

function availabilityFor(records: any[], assetCount: number, hours: number): number {
  if (hours <= 0) return 100
  const downtime = records.reduce((sum, r) => sum + downtimeHours(r), 0)
  const capacity = assetCount * hours
  return Math.max(0, Math.min(100, (1 - downtime / capacity) * 100))
}

/**
 * Period-wide availability, computed exactly as the series is, so the headline cannot disagree.
 * Returns 0 for an empty fleet — see `generateUptimeData`: there is no availability to report, and
 * the consumer shows an empty state rather than a perfect score.
 */
export function calculateAvailability(assets: any[], records: any[], period: Period): number {
  if (period.buckets.length === 0 || assets.length === 0) return 0
  const hours = period.buckets.reduce((sum, b) => sum + BUCKET_HOURS(b), 0)
  return Math.round(availabilityFor(records, assets.length, hours) * 10) / 10
}

export function generateMaintenanceTypeData(records: any[]) {
  const typeCount = records.reduce((acc: Record<string, number>, record: any) => {
    // There is no predictive-maintenance record type in this system. This used to manufacture a
    // "Predictive" slice as 30% of the preventive count and render it in the pie chart as real.
    const type = record?.scheduleId ? 'Preventive' : 'Corrective'
    acc[type] = (acc[type] || 0) + 1
    return acc
  }, {})

  return Object.entries(typeCount).map(([name, value]) => ({
    name,
    value: value as number,
    fill: getMaintenanceTypeColor(name),
  }))
}

export function generateAssetCategoryUptime(assets: any[]) {
  const categoryMap: Record<string, { total: number; operational: number }> = {}

  for (const asset of assets) {
    const cat = asset.category || asset.type || 'Uncategorized'
    if (!categoryMap[cat]) categoryMap[cat] = { total: 0, operational: 0 }
    categoryMap[cat]!.total++
    const isOp = asset.status === 'operational' || asset.status === 'active' ||
                 asset.statusText === 'Online' || asset.condition === 'excellent' || asset.condition === 'good'
    if (isOp) categoryMap[cat]!.operational++
  }

  return Object.entries(categoryMap).map(([category, { total, operational }]) => ({
    category,
    uptime: total > 0 ? Math.round((operational / total) * 100 * 10) / 10 : 0,
    count: total,
  }))
}

export function calculateMTBF(schedules: any[]) {
  // Calculate based on maintenance schedules frequency
  const avgFrequency = schedules.reduce((sum, schedule) => {
    const freq = schedule.frequency
    const days = freq === 'daily' ? 1 : freq === 'weekly' ? 7 :
                 freq === 'monthly' ? 30 : freq === 'quarterly' ? 90 : 365
    return sum + days
  }, 0) / (schedules.length || 1)

  return avgFrequency * 4 // Convert to hours (assuming 4 hours per day average)
}

/**
 * Daily activity density across the whole window, for the calendar heatmap.
 *
 * Deliberately NOT bucketed: the heatmap's whole value is showing the texture the buckets average
 * away — which weeks ran hot, which days are dead. A 6-month period has 6 cost bars but ~180 cells
 * here, and that difference is the point.
 */
export function generateActivityHeatmap(
  records: any[],
  tickets: any[],
  period: Period,
): Array<{ date: string; count: number }> {
  if (period.buckets.length === 0) return []

  const counts = new Map<string, number>()
  const key = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

  const start = period.buckets[0]!.start
  const end = period.buckets[period.buckets.length - 1]!.end

  // Seed every day in range so a quiet day is an explicit zero, not a gap the grid has to guess at.
  for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate()); d < end; d.setDate(d.getDate() + 1)) {
    counts.set(key(d), 0)
  }

  for (const row of [...records, ...tickets]) {
    const d = recordDate(row)
    if (!d) continue
    const k = key(d)
    if (counts.has(k)) counts.set(k, counts.get(k)! + 1)
  }

  return Array.from(counts, ([date, count]) => ({ date, count }))
}

/**
 * Work-order counts by status, ordered along the real lifecycle rather than alphabetically —
 * the order is what makes the funnel readable.
 */
const STATUS_ORDER = ['scheduled', 'open', 'in_progress', 'in-progress', 'partially_completed', 'completed', 'failed', 'cancelled', 'overdue']

export function generateWorkOrderStatus(
  records: any[],
  tickets: any[],
): Array<{ status: string; count: number }> {
  const counts = new Map<string, number>()
  for (const row of [...records, ...tickets]) {
    const raw = String(row?.status ?? 'unknown').toLowerCase()
    counts.set(raw, (counts.get(raw) || 0) + 1)
  }

  const label = (s: string) =>
    s.replace(/[_-]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())

  return Array.from(counts, ([status, count]) => ({ status, count, label: label(status) }))
    .sort((a, b) => {
      const ia = STATUS_ORDER.indexOf(a.status)
      const ib = STATUS_ORDER.indexOf(b.status)
      // Anything unrecognised sorts after the known lifecycle, by volume.
      if (ia === -1 && ib === -1) return b.count - a.count
      if (ia === -1) return 1
      if (ib === -1) return -1
      return ia - ib
    })
    .map(({ status, count, label: l }) => ({ status: l, count }))
}

/** Stock-transaction volume and value per bucket, replacing a hardcoded six-month window. */
export function generateVolumeTrend(
  transactions: any[],
  period: Period,
): Array<{ month: string; volume: number; value: number }> {
  return groupIntoBuckets(transactions, period).map((rows, i) => ({
    month: period.buckets[i]!.label,
    volume: rows.length,
    value: Math.round(rows.reduce((sum, t) => sum + (Number(t?.totalAmount) || 0), 0)),
  }))
}
