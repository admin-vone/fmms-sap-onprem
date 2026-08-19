/**
 * Pure report analytics — records in, chart data out. Lifted VERBATIM out of
 * app/api/reports/route.ts, which was 1,252 lines with exactly ONE export (GET), so none of
 * this — MTBF, uptime, completion rate, cost trend — could be imported or tested by anything.
 * No I/O, no next/server, no Mongoose: this layer imports nothing from the app.
 */

import type { Period } from './periods'
import { withinPeriod } from './periods'
import { generateAssetCategoryUptime } from './charts'
import { getPerformanceColor } from './colors'

export function generateAssetsReport(assetsData: any, maintenanceData: any, period: Period) {
  // Assets are a present-tense inventory; the maintenance history they are judged against is not,
  // so only the records are period-scoped — the same rule ./overview applies.
  const assets = assetsData.assets || [];
  const records = withinPeriod(maintenanceData?.records || [], period);

  // Asset performance distribution by condition
  const performanceData = assets.reduce((acc: any, asset: any) => {
    const condition = asset.condition || 'fair';
    acc[condition] = (acc[condition] || 0) + 1;
    return acc;
  }, {});

  const assetPerformanceData = Object.entries(performanceData).map(([key, value]) => ({
    name: key.charAt(0).toUpperCase() + key.slice(1),
    value: value as number,
    fill: getPerformanceColor(key)
  }));

  // Asset uptime by category — deterministic, no Math.random()
  const categoryUptime = generateAssetCategoryUptime(assets);

  // Critical assets: condition is poor or critical, or no maintenance in last 90 days
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const criticalAssets = assets
    .filter((a: any) => a.condition === 'poor' || a.condition === 'critical' || a.status === 'offline')
    .slice(0, 5)
    .map((a: any) => {
      // Find last maintenance record for this asset
      const assetRecords = records.filter((r: any) =>
        r.assetId === (a._id?.toString() || a.id) ||
        r.assetName === (a.assetName || a.name)
      );
      const lastMaintDate = assetRecords.length > 0
        ? new Date(Math.max(...assetRecords.map((r: any) => new Date(r.completedDate || r.createdAt).getTime())))
        : null;
      const daysSince = lastMaintDate
        ? Math.floor((Date.now() - lastMaintDate.getTime()) / (1000 * 60 * 60 * 24))
        : null;

      return {
        id: a._id?.toString() || a.id || '',
        name: a.assetName || a.name || 'Unknown Asset',
        location: a.location || a.area || 'Unknown Location',
        condition: a.condition || 'unknown',
        status: a.status || 'unknown',
        daysSinceLastMaintenance: daysSince,
        isOverdue: daysSince !== null && daysSince > 90
      };
    });

  const totalAssets = assets.length;
  const activeAssets = assets.filter((a: any) =>
    a.status === 'operational' || a.status === 'active' || a.statusText === 'Online' ||
    a.statusText === 'operational' || a.statusText === 'available'
  ).length;
  const underMaintenance = assets.filter((a: any) =>
    a.status === 'maintenance' || a.status === 'under_maintenance'
  ).length;

  // Average uptime: % of operational assets
  const averageUptime = totalAssets > 0
    ? `${((activeAssets / totalAssets) * 100).toFixed(1)}%`
    : '0%';

  return {
    performance: assetPerformanceData,
    categoryUptime,
    totalAssets,
    activeAssets,
    underMaintenance,
    averageUptime,
    criticalAssets,
    operationalAssets: activeAssets
  };
}
