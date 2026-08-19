/**
 * Pure report analytics — records in, chart data out. Lifted VERBATIM out of
 * app/api/reports/route.ts, which was 1,252 lines with exactly ONE export (GET), so none of
 * this — MTBF, uptime, completion rate, cost trend — could be imported or tested by anything.
 * No I/O, no next/server, no Mongoose: this layer imports nothing from the app.
 */

/**
 * The empty state for when the report's source endpoints cannot be reached.
 *
 * This used to FABRICATE the report: maintenanceCosts 24685, completionRate 87%, assetUptime 94.3%,
 * 150 assets, 45 tickets, 32 records — plus invented weekly completion rates, a seven-day uptime
 * curve and a 315/135/95 maintenance-type split. `app/api/reports/route.ts` returns this from the
 * `catch` around every internal fetch, so a single failed call rendered those numbers to the Reports
 * page as real operational data. For a maintenance system that is a compliance problem, not a
 * cosmetic one.
 *
 * Zeros and empty arrays only. An empty state is not a fiction.
 */
export function generateFallbackData(_reportType: string, _timeRange: string) {
  return {
    overview: {
      maintenanceCosts: 0,
      completionRate: 0,
      assetUptime: 0,
      totalAssets: 0,
      totalTickets: 0,
      totalMaintenanceRecords: 0
    },
    charts: {
      costTrend: [] as any[],
      completionRate: [] as any[],
      uptime: [] as any[],
      maintenanceTypes: [] as any[]
    }
  };
}
