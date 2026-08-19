/**
 * Pure report analytics — rows in, report out. No I/O, no next/server, no Mongoose.
 *
 * The headline figures here and the series in ./charts are computed from the SAME rows with the SAME
 * arithmetic, deliberately. They used not to be: the headline summed every fetched record with no
 * date filter while the series bucketed by month, and the headline priced labour as
 * `actualDuration || 0` while the series priced it as `actualDuration || estimatedDuration || 0`.
 * Two divergences, and together they put "$5,390" above a cost chart reading 0 for every month.
 */

import type { Period } from './periods'
import { withinPeriod } from './periods'
import {
  generateCostTrendData,
  generateCompletionRateData,
  generateUptimeData,
  generateMaintenanceTypeData,
  generateActivityHeatmap,
  generateWorkOrderStatus,
  calculateAvailability,
  hasDowntimeData,
  recordCost,
} from './charts'

const isCompleted = (row: any) => row?.status === 'completed'

const isOperational = (asset: any) =>
  asset?.status === 'operational' || asset?.status === 'active' ||
  asset?.statusText === 'Online' || asset?.statusText === 'operational' ||
  asset?.statusText === 'available'

export function generateOverviewReport(
  maintenanceData: any,
  ticketsData: any,
  assetsData: any,
  _partsData: any,
  period: Period,
) {
  // Scoped ONCE, here. Every total and every series below reads these arrays and only these, so a
  // row can never be counted in a headline while belonging to no bucket.
  const records = withinPeriod(maintenanceData?.records || [], period)
  const tickets = withinPeriod(ticketsData?.tickets || [], period)
  // Assets are a present-tense inventory, not a dated event stream — they are not period-filtered.
  const assets = assetsData?.assets || []

  const maintenanceCosts = records.reduce((total: number, record: any) => total + recordCost(record), 0)

  const totalWorkOrders = tickets.length + records.length
  const completedWorkOrders = tickets.filter(isCompleted).length + records.filter(isCompleted).length
  const completionRate = totalWorkOrders > 0 ? (completedWorkOrders / totalWorkOrders) * 100 : 0

  const operationalAssets = assets.filter(isOperational).length

  return {
    overview: {
      maintenanceCosts: Math.round(maintenanceCosts),
      completionRate: Math.round(completionRate),
      // Availability across the period, computed by the same function that fills the series.
      assetUptime: calculateAvailability(assets, records, period),
      // Whether that figure MEANS anything. Availability derives from `actualDuration`; when no
      // record carries one, the arithmetic yields a perfect score from an absence of data. The
      // consumer shows "Downtime not recorded" rather than asserting 100%.
      downtimeTracked: hasDowntimeData(records),
      // The present-tense snapshot, kept separate because it answers a different question.
      operationalAssets,
      totalAssets: assets.length,
      totalTickets: tickets.length,
      totalMaintenanceRecords: records.length,
      completedWorkOrders,
      totalWorkOrders,
      periodLabel: period.label,
    },
    charts: {
      costTrend: generateCostTrendData(records, period),
      completionRate: generateCompletionRateData(tickets, records, period),
      uptime: generateUptimeData(assets, records, period),
      maintenanceTypes: generateMaintenanceTypeData(records),
      // Day-level texture the bucketed series cannot show, and the work-order lifecycle split.
      activity: generateActivityHeatmap(records, tickets, period),
      workOrderStatus: generateWorkOrderStatus(records, tickets),
    },
  }
}
