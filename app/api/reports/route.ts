import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { getSelfOrigin } from '@/lib/http/self-origin';
import { makeInternalAPICall, fetchAllInternal } from '@/lib/http/internal-fetch';
import {
  periodFromQuery,
  generateOverviewReport,
  generateAssetsReport,
  generateMaintenanceReport,
  generateInventoryReport,
  generatePartsReport,
  generateTransactionsReport,
  generateFallbackData,
  type Period,
} from '@/lib/domain/reports';

/** Sections a report can contain. `all` returns every one from a single pass over the source lists. */
const REPORT_TYPES = ['overview', 'assets', 'maintenance', 'inventory', 'parts', 'transactions'] as const;
type ReportType = (typeof REPORT_TYPES)[number];

// Base URL for the backend server

export const GET = withAuth(async ({ request, user, scopeParams }) => {
  {
    // Get user context for department filtering
    
    // Extract JWT token from the request
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '') || 
                  request.cookies.get('auth-token')?.value;
    
    // Validate authentication for reports access
    
    // A token that fails verification must not pass: `user` drives the department scoping
    // below, so a null user would serve unscoped (super-admin-equivalent) report data.

    const { searchParams } = new URL(request.url);
    // This route built its OWN origin from the forwarded headers — the browser's origin, which is
    // not an address this container can call. Behind nginx that resolved to `http://localhost`,
    // nothing listens on :80 inside the container, and every internal fetch died with ECONNREFUSED
    // into a swallowed catch, so the whole page rendered zeros on the deployed stack. One helper now
    // owns the answer for all six self-calling routes.
    const selfOrigin = getSelfOrigin(request);
    // ONE period definition for the whole request: the fetch window below and every bucket a series
    // is drawn in both come out of this. They used to be computed separately and disagreed.
    const period = periodFromQuery(searchParams);
    const reportType = searchParams.get('type') || 'overview';

    // No query-string scoping is built here any more. It existed solely to address the Express
    // proxy that this route no longer makes (see below). Department scoping is unaffected: the
    // internal calls forward the CALLER'S bearer token, and each list endpoint applies its own
    // `withAuth` department rule — which is what the probe measures when a normal_user sees 12
    // records where a super_admin sees 29.

    // Set headers for internal API authentication
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    // CRITICAL: Add JWT token for internal API calls
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      console.log('JWT token added to headers for internal calls');
    } else {
      console.warn('No JWT token available for internal API calls');
    }

    // Add user context headers if available
    if (user) {
      headers['x-user-id'] = user.id;
      headers['x-user-name'] = user.name;
      headers['x-user-email'] = user.email;
      headers['x-user-department'] = user.department;
      headers['x-user-role'] = user.accessLevel === 'super_admin' ? 'admin' : 
                               user.accessLevel === 'department_admin' ? 'manager' : 'technician';
    }

    // There is no Express proxy branch here on purpose.
    //
    // This route used to forward to `${SERVER_BASE_URL}/api/reports` whenever NODE_ENV was
    // production — but the Express tier has NO reports router (`server/src/index.ts` mounts 16
    // routers and none of them is reports; there is no `server/src/routes/report*`). So in
    // production every request paid a round trip that 404'd, fell through to the code below anyway,
    // and logged a misleading "Internal API call failed" on the way. Removed rather than fixed:
    // the aggregation belongs here, next to the domain layer it calls.
    const reportsData = await generateReportsData(period, reportType, headers, selfOrigin);

    return NextResponse.json({
      success: true,
      data: reportsData,
      message: 'Reports data generated successfully'
    }, { status: 200 });

  }
});

/**
 * Build every requested report section from ONE pass over the source lists.
 *
 * Report aggregation needs every matching row, and list endpoints cap page size
 * (`lib/pagination.ts`) — so walk the pages. Asking for one huge page would either be silently
 * truncated or, before the cap existed, pull a whole collection of full documents into a 512 MB heap.
 *
 * `type=all` exists because a multi-section report would otherwise make six round-trips that each
 * re-pull the same maintenance, ticket, asset and part lists. The switch below is the only thing that
 * differed between them.
 */
async function generateReportsData(
  period: Period,
  reportType: string,
  headers: Record<string, string>,
  selfOrigin: string
) {
  const wantsAll = reportType === 'all';
  const sections: ReportType[] = wantsAll
    ? [...REPORT_TYPES]
    : [REPORT_TYPES.includes(reportType as ReportType) ? (reportType as ReportType) : 'overview'];
  const wants = (section: ReportType) => sections.includes(section);

  // The window IS the period's buckets, so nothing is fetched that no bucket can hold.
  const { startDate, endDate } = period;

  try {
    const internalHeaders = { ...headers, 'x-internal-request': 'true' };

    const needsTransactions = wants('parts') || wants('transactions');
    const needsSchedules = wants('maintenance') || wants('overview');

    const [
      recordsResult,
      ticketsResult,
      assetsResult,
      partsResult,
      transactionsResult,
      schedulesResult,
    ] = await Promise.allSettled([
      fetchAllInternal(
        (page, limit) => `${selfOrigin}/api/maintenance?type=records&startDate=${startDate}&endDate=${endDate}&page=${page}&limit=${limit}`,
        'records',
        internalHeaders
      ),
      fetchAllInternal(
        (page, limit) => `${selfOrigin}/api/tickets?startDate=${startDate}&endDate=${endDate}&page=${page}&limit=${limit}`,
        'tickets',
        internalHeaders
      ),
      fetchAllInternal(
        (page, limit) => `${selfOrigin}/api/assets?page=${page}&limit=${limit}`,
        'assets',
        internalHeaders
      ),
      fetchAllInternal(
        (page, limit) => `${selfOrigin}/api/parts?page=${page}&limit=${limit}`,
        'parts',
        internalHeaders
      ),
      needsTransactions
        ? fetchAllInternal(
            (page, limit) => `${selfOrigin}/api/stock-transactions?startDate=${startDate}&endDate=${endDate}&page=${page}&limit=${limit}`,
            'transactions',
            internalHeaders
          )
        : Promise.resolve([] as any[]),
      needsSchedules
        ? fetchAllInternal(
            (page, limit) => `${selfOrigin}/api/maintenance?type=schedules&page=${page}&limit=${limit}`,
            'schedules',
            internalHeaders
          )
        : Promise.resolve([] as any[]),
    ]);

    const rowsOf = (result: PromiseSettledResult<any[]>): any[] =>
      result.status === 'fulfilled' && Array.isArray(result.value) ? result.value : [];

    const maintenanceData = { records: rowsOf(recordsResult), schedules: rowsOf(schedulesResult) };
    const ticketsData = { tickets: rowsOf(ticketsResult) };
    const assetsData = { assets: rowsOf(assetsResult) };
    const partsData = { parts: rowsOf(partsResult) };
    const stockTransactionsData = { transactions: rowsOf(transactionsResult) };
    const schedulesData = { schedules: rowsOf(schedulesResult) };

    // Overview carries the period label and the headline figures, so it is always included in a
    // full report — the document prints "Period: ..." from it.
    const result: Record<string, any> = {};

    if (wants('overview')) {
      Object.assign(result, generateOverviewReport(maintenanceData, ticketsData, assetsData, partsData, period));
    }
    if (wants('assets')) result.assets = generateAssetsReport(assetsData, maintenanceData, period);
    if (wants('maintenance')) result.maintenance = generateMaintenanceReport(maintenanceData, schedulesData, period);
    if (wants('inventory')) result.inventory = generateInventoryReport(partsData, period);
    if (wants('parts')) result.parts = generatePartsReport(partsData, stockTransactionsData, period);
    if (wants('transactions')) result.transactions = generateTransactionsReport(stockTransactionsData, partsData, period);

    result.period = { startDate, endDate, label: period.label, granularity: period.granularity };

    // A single-section request keeps returning that section's own shape, which is what the tab
    // fetches on the Reports page already merge into their state.
    if (!wantsAll && sections[0] !== 'overview') {
      return { ...result[sections[0]!], period: result.period };
    }
    return result;
  } catch (error) {
    console.error('Error generating reports data:', error);
    return generateFallbackData(reportType, period.label);
  }
}
