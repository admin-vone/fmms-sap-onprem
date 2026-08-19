import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { fetchAllPages } from '@/lib/fetch-all-pages';
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';
import { getSelfOrigin } from '@/lib/http/self-origin';

// Base URL for the backend server

/**
 * Page through a list endpoint and return every row. These rows are counted, so a
 * truncated fetch silently produces wrong dashboard numbers.
 */
async function fetchAllStatRows(
  baseUrl: string,
  itemsKey: string,
  headers: Record<string, string>
): Promise<any[]> {
  const separator = baseUrl.includes('?') ? '&' : '?';

  return fetchAllPages<any>(async (page, limit) => {
    const response = await fetch(`${baseUrl}${separator}page=${page}&limit=${limit}`, {
      headers: { ...headers, 'x-internal-request': 'true' }
    });
    if (!response.ok) {
      console.error(`reports/stats: ${baseUrl} returned ${response.status}`);
      return { items: [], totalPages: 1 };
    }
    const json = await response.json();
    return {
      items: json?.data?.[itemsKey] ?? [],
      totalPages: json?.data?.pagination?.totalPages ?? 1,
    };
  });
}

export const GET = withAuth(async ({ request, user, scopeParams }) => {
  {

    const { searchParams } = new URL(request.url);
    const timeRange = searchParams.get('timeRange') || 'month';
    
    // Build query parameters for backend
    const queryParams = new URLSearchParams();
    queryParams.append('timeRange', timeRange);
    
    // Add department filter for non-super-admin users
    scopeParams(queryParams);

    // Set user headers for backend authentication
    const headers: Record<string, string> = {
      // Express authenticates on the Bearer token; x-user-* headers are NOT auth (see lib/http/bearer.ts).
      ...authHeader(request),
      'Content-Type': 'application/json',
    };

    if (user) {
      headers['x-user-id'] = user.id;
      headers['x-user-name'] = user.name;
      headers['x-user-email'] = user.email;
      headers['x-user-department'] = user.department;
      headers['x-user-role'] = user.accessLevel === 'super_admin' ? 'admin' : 
                               user.accessLevel === 'department_admin' ? 'manager' : 'technician';
    }

    // These sub-fetches used to hardcode `http://localhost:3000`. On the real deployment the app runs
    // behind nginx on :80, so that address does not exist — every fetch failed and every stat read 0.
    const statsData = await generateStatsData(user, timeRange, headers, getSelfOrigin(request));
    
    return NextResponse.json({
      success: true,
      data: statsData,
      message: 'Report statistics generated successfully'
    }, { status: 200 });

  }
});

// Helper function to generate comprehensive statistics
async function generateStatsData(user: any, timeRange: string, headers: Record<string, string>, origin: string) {
  const now = new Date();
  const timeRanges = getTimeRangeFilters(timeRange, now);
  
  try {
    // Fetch data from multiple endpoints in parallel
    const [
      maintenanceStatsResponse,
      assetStatsResponse,
      partsStatsResponse,
      ticketRows,
      maintenanceRecordRows
    ] = await Promise.allSettled([
      // Fetch maintenance stats
      fetch(`${origin}/api/maintenance/stats`, {
        headers: { ...headers, 'x-internal-request': 'true' }
      }),
      // Fetch asset stats
      fetch(`${origin}/api/assets/stats`, {
        headers: { ...headers, 'x-internal-request': 'true' }
      }),
      // Fetch parts stats
      fetch(`${origin}/api/parts/stats`, {
        headers: { ...headers, 'x-internal-request': 'true' }
      }),
      // Tickets and maintenance records feed COUNTS — every row must be fetched, and
      // list endpoints cap page size, so page through them.
      fetchAllStatRows(`${origin}/api/tickets`, 'tickets', headers),
      fetchAllStatRows(`${origin}/api/maintenance?type=records`, 'records', headers)
    ]);

    // Process responses with error handling
    const maintenanceStats = await processResponse(maintenanceStatsResponse, { data: {} });
    const assetStats = await processResponse(assetStatsResponse, { data: {} });
    const partsStats = await processResponse(partsStatsResponse, { data: {} });
    const ticketsData = { tickets: ticketRows.status === 'fulfilled' ? ticketRows.value : [] };
    const maintenanceRecords = { records: maintenanceRecordRows.status === 'fulfilled' ? maintenanceRecordRows.value : [] };

    // Calculate comprehensive statistics
    const stats = calculateComprehensiveStats(
      maintenanceStats.data,
      assetStats.data,
      partsStats.data,
      ticketsData,
      maintenanceRecords,
      timeRanges
    );

    return stats;

  } catch (error) {
    console.error('Error generating stats data:', error);
    // Return fallback statistics
    return generateFallbackStats(timeRange);
  }
}

// Helper function to process API responses
async function processResponse(response: PromiseSettledResult<Response>, fallback: any) {
  if (response.status === 'fulfilled' && response.value.ok) {
    try {
      return await response.value.json();
    } catch (error) {
      console.error('Error parsing response:', error);
      return fallback;
    }
  }
  return fallback;
}

// Helper function to get time range filters
function getTimeRangeFilters(timeRange: string, now: Date) {
  const endDate = now.toISOString();
  let startDate: string;
  
  switch (timeRange) {
    case 'week':
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
      break;
    case 'quarter':
      startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();
      break;
    case 'year':
      startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000).toISOString();
      break;
    case 'month':
    default:
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
      break;
  }
  
  return { startDate, endDate };
}

// Calculate comprehensive statistics from all data sources
function calculateComprehensiveStats(
  maintenanceStats: any,
  assetStats: any,
  partsStats: any,
  ticketsData: any,
  maintenanceRecords: any,
  timeRanges: any
) {
  const tickets = ticketsData.tickets || [];
  const records = maintenanceRecords.records || [];

  // Filter data by time range
  const filteredTickets = filterByDateRange(tickets, timeRanges, 'loggedDateTime');
  const filteredRecords = filterByDateRange(records, timeRanges, 'completedDate');

  // Calculate key metrics
  const totalWorkOrders = filteredTickets.length + filteredRecords.length;
  const completedWorkOrders = filteredTickets.filter((t: any) => t.status === 'completed').length + 
                             filteredRecords.filter((r: any) => r.status === 'completed').length;
  
  const completionRate = totalWorkOrders > 0 ? (completedWorkOrders / totalWorkOrders) * 100 : 0;

  // Calculate maintenance costs
  const maintenanceCosts = calculateMaintenanceCosts(filteredRecords);

  // Calculate asset uptime from asset stats or default calculation
  const assetUptime = assetStats.uptime || calculateAssetUptime(assetStats);

  // Calculate MTTR and MTBF
  const mttr = calculateMTTR(filteredRecords);
  const mtbf = calculateMTBF(filteredRecords);

  // Calculate inventory metrics
  const inventoryMetrics = calculateInventoryMetrics(partsStats);

  // Generate trend data
  const trends = generateTrendData(filteredTickets, filteredRecords, timeRanges);

  return {
    overview: {
      maintenanceCosts: Math.round(maintenanceCosts),
      completionRate: Math.round(completionRate),
      assetUptime: Math.round(assetUptime * 10) / 10,
      totalWorkOrders,
      completedWorkOrders,
      pendingWorkOrders: totalWorkOrders - completedWorkOrders
    },
    maintenance: {
      mttr: Math.round(mttr * 10) / 10,
      mtbf: Math.round(mtbf),
      totalRecords: records.length,
      completedRecords: records.filter((r: any) => r.status === 'completed').length,
      averageCompletionTime: mttr
    },
    // `/api/assets/stats` returns totalAssets/operationalAssets/maintenanceAssets — NOT
    // total/operational/maintenance. Every key here was wrong, so even once the endpoint was reachable
    // these tiles still read 0. outOfService is derived: it is not reported separately.
    assets: {
      total: assetStats.totalAssets || 0,
      operational: assetStats.operationalAssets || 0,
      maintenance: assetStats.maintenanceAssets || 0,
      outOfService: Math.max(
        (assetStats.totalAssets || 0) - (assetStats.operationalAssets || 0) - (assetStats.maintenanceAssets || 0),
        0
      ),
      uptime: assetUptime
    },
    inventory: inventoryMetrics,
    trends: trends,
    timeRange: timeRanges
  };
}

// Helper functions for calculations
function filterByDateRange(items: any[], timeRanges: any, dateField: string) {
  return items.filter((item: any) => {
    const itemDate = new Date(item[dateField] || item.createdAt);
    const start = new Date(timeRanges.startDate);
    const end = new Date(timeRanges.endDate);
    return itemDate >= start && itemDate <= end;
  });
}

function calculateMaintenanceCosts(records: any[]) {
  return records.reduce((total: number, record: any) => {
    const partsCost = record.partsStatus?.reduce((sum: number, part: any) => sum + (part.cost || 0), 0) || 0;
    const laborCost = (record.actualDuration || 0) * 50; // Assume $50/hour labor cost
    return total + partsCost + laborCost;
  }, 0);
}

function calculateAssetUptime(assetStats: any) {
  const total = assetStats.totalAssets || 1;
  const operational = assetStats.operationalAssets || 0;
  return (operational / total) * 100;
}

function calculateMTTR(records: any[]) {
  const completedRecords = records.filter((r: any) => r.status === 'completed' && r.actualDuration);
  if (completedRecords.length === 0) return 4.2; // Default MTTR
  
  const totalDuration = completedRecords.reduce((sum: number, r: any) => sum + (r.actualDuration || 0), 0);
  return totalDuration / completedRecords.length;
}

function calculateMTBF(records: any[]) {
  // Simplified MTBF calculation based on maintenance frequency
  if (records.length === 0) return 168; // Default MTBF in hours
  
  // Calculate average time between maintenance records
  const sortedRecords = records
    .filter((r: any) => r.completedDate)
    .sort((a: any, b: any) => new Date(a.completedDate).getTime() - new Date(b.completedDate).getTime());
  
  if (sortedRecords.length < 2) return 168;
  
  const intervals = [];
  for (let i = 1; i < sortedRecords.length; i++) {
    const prev = new Date(sortedRecords[i - 1].completedDate);
    const curr = new Date(sortedRecords[i].completedDate);
    intervals.push((curr.getTime() - prev.getTime()) / (1000 * 60 * 60)); // Convert to hours
  }
  
  return intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;
}

function calculateInventoryMetrics(partsStats: any) {
  // `/api/parts/stats` nests its numbers under `overview` and names them totalParts/lowStockParts/
  // outOfStockParts/criticalParts. This read `partsStats.total`/`.lowStock`/`.critical` — every key was
  // wrong, so the inventory tiles read 0 even when the endpoint answered.
  const o = partsStats?.overview ?? {};
  return {
    totalParts: o.totalParts || 0,
    totalValue: o.totalValue || 0,
    lowStockItems: o.lowStockParts || 0,
    outOfStockItems: o.outOfStockParts || 0,
    criticalParts: o.criticalParts || 0
  };
}

function generateTrendData(tickets: any[], records: any[], timeRanges: any) {
  // Generate daily/weekly/monthly trends based on time range
  const timeUnit = getTimeUnit(timeRanges);
  const periods = generateTimePeriods(timeRanges, timeUnit);
  
  return periods.map(period => ({
    period: period.label,
    tickets: countItemsInPeriod(tickets, period, 'loggedDateTime'),
    maintenance: countItemsInPeriod(records, period, 'completedDate'),
    costs: calculateCostsInPeriod(records, period)
  }));
}

function getTimeUnit(timeRanges: any) {
  const diffDays = Math.ceil((new Date(timeRanges.endDate).getTime() - new Date(timeRanges.startDate).getTime()) / (1000 * 60 * 60 * 24));
  
  if (diffDays <= 7) return 'day';
  if (diffDays <= 60) return 'week';
  return 'month';
}

function generateTimePeriods(timeRanges: any, timeUnit: string) {
  const periods = [];
  const start = new Date(timeRanges.startDate);
  const end = new Date(timeRanges.endDate);
  
  let current = new Date(start);
  let periodIndex = 0;
  
  while (current < end && periodIndex < 20) { // Limit to 20 periods max
    const periodEnd = new Date(current);
    
    switch (timeUnit) {
      case 'day':
        periodEnd.setDate(current.getDate() + 1);
        break;
      case 'week':
        periodEnd.setDate(current.getDate() + 7);
        break;
      case 'month':
        periodEnd.setMonth(current.getMonth() + 1);
        break;
    }
    
    if (periodEnd > end) periodEnd.setTime(end.getTime());
    
    periods.push({
      label: formatPeriodLabel(current, timeUnit),
      start: new Date(current),
      end: new Date(periodEnd)
    });
    
    current = new Date(periodEnd);
    periodIndex++;
  }
  
  return periods;
}

function formatPeriodLabel(date: Date, timeUnit: string) {
  switch (timeUnit) {
    case 'day':
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    case 'week':
      return `Week ${Math.ceil(date.getDate() / 7)}`;
    case 'month':
      return date.toLocaleDateString('en-US', { month: 'short' });
    default:
      return date.toLocaleDateString();
  }
}

function countItemsInPeriod(items: any[], period: any, dateField: string) {
  return items.filter((item: any) => {
    const itemDate = new Date(item[dateField] || item.createdAt);
    return itemDate >= period.start && itemDate < period.end;
  }).length;
}

function calculateCostsInPeriod(records: any[], period: any) {
  const periodRecords = records.filter((record: any) => {
    const recordDate = new Date(record.completedDate || record.createdAt);
    return recordDate >= period.start && recordDate < period.end;
  });
  
  return calculateMaintenanceCosts(periodRecords);
}

/**
 * The empty state for when the stats sources cannot be reached.
 *
 * This function used to FABRICATE the report: maintenanceCosts 24685, completionRate 87%,
 * assetUptime 94.3%, 150 assets, 1250 parts — and `generateFallbackTrends` built the trend charts
 * out of `Math.random()`. Those invented figures were returned to the Reports page and rendered as
 * real operational data, which for a maintenance system is a compliance problem, not a cosmetic one.
 *
 * It is now zeros. An empty state is not a fiction — the same ruling already applied to the safety
 * records and the dashboard activity feed.
 */
function generateFallbackStats(_timeRange: string) {
  return {
    overview: {
      maintenanceCosts: 0,
      completionRate: 0,
      assetUptime: 0,
      totalWorkOrders: 0,
      completedWorkOrders: 0,
      pendingWorkOrders: 0
    },
    maintenance: {
      mttr: 0,
      mtbf: 0,
      totalRecords: 0,
      completedRecords: 0,
      averageCompletionTime: 0
    },
    assets: {
      total: 0,
      operational: 0,
      maintenance: 0,
      outOfService: 0,
      uptime: 0
    },
    inventory: {
      totalParts: 0,
      totalValue: 0,
      lowStockItems: 0,
      outOfStockItems: 0,
      criticalParts: 0
    },
    trends: []
  };
}
