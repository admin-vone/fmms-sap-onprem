import { NextResponse } from 'next/server'
import Employee from '@/models/Employee';
import { withAuth } from '@/lib/http/with-auth';
import { authHeader } from '@/lib/http/bearer';
import { SERVER_BASE_URL as SERVER_API_URL } from '@/lib/http/server-url';
import { fetchAllPages } from '@/lib/fetch-all-pages';
import { periodFromQuery } from '@/lib/domain/reports/periods';
import { buildEmployeeAnalytics, type WorkRow } from '@/lib/domain/employee-analytics';

/**
 * Employee analytics for a requested period.
 *
 * This route used to be a straight proxy to Express `getAnalytics`, which accepts no period at all
 * (`server/src/services/employeeService.ts:391`) — so the UI's 3m/6m/12m selector re-fetched the
 * identical payload on every change and nothing moved. It is now the route that OWNS the period:
 * it resolves one `Period`, asks Express only for the work history inside that window, and derives
 * every figure from it.
 *
 * The period lives here rather than in Express on purpose. `server/tsconfig.json:7` sets
 * `rootDir: ./src`, so the Express tier cannot import `lib/domain/reports/periods.ts`; computing
 * buckets there would mean a SECOND copy of the window logic, which is the exact divergence that
 * made the Reports cost trend read zero while its headline read $5,390.
 */
export const GET = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess }) => {
  const { id } = await context.params

  // Department guard: this route reaches Express, which does NOT scope by department, so a
  // Production user could read a Maintenance employee's record by id. Resolve the TARGET's
  // department and apply the same rule the sibling `details` route already applies. A missing
  // employee is left to the proxy so the existing 404 behaviour is unchanged.
  const target = await Employee.findById(id).select('department').lean() as any;
  if (target && !canAccess(target.department)) {
    return NextResponse.json(
      { success: false, message: 'Access denied - You can only view employees from your department' },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url)
  const period = periodFromQuery(searchParams)

  const headers = {
    'Content-Type': 'application/json',
    ...authHeader(request),
    'x-user-id': user.id,
    'x-user-email': user.email,
    'x-user-department': user.department || '',
    'x-user-role': user.role || 'user',
  }

  // Walk the pages rather than asking for one large one: the work-history endpoint caps `limit` at
  // MAX_PAGE_SIZE like every list endpoint here, so a year of activity does not fit in one response.
  let upstreamError: { status: number; message: string } | null = null

  const rows = await fetchAllPages<WorkRow>(async (page, limit) => {
    const query = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      startDate: period.startDate,
      endDate: period.endDate,
    })

    const response = await fetch(`${SERVER_API_URL}/api/employees/${id}/work-history?${query}`, {
      method: 'GET',
      headers,
    })

    const body = await response.json().catch(() => ({}))

    if (!response.ok) {
      upstreamError = {
        status: response.status,
        message: body?.message || 'Failed to fetch employee analytics',
      }
      return { items: [], totalPages: 1 }
    }

    // Express returns `{ success, data: { items, pagination } }` for this endpoint.
    const payload = body?.data ?? body
    return {
      items: payload?.items ?? [],
      totalPages: payload?.pagination?.totalPages ?? 1,
    }
  })

  // An upstream failure is surfaced, never rendered as a healthy page of zeros. That silent-empty
  // behaviour is what made the deployed Reports page show a clean wall of zeros over a full database.
  if (upstreamError) {
    const failure = upstreamError as { status: number; message: string }
    return NextResponse.json(
      { success: false, message: failure.message },
      { status: failure.status }
    )
  }

  return NextResponse.json({
    success: true,
    data: buildEmployeeAnalytics(rows, period),
    message: 'Employee analytics retrieved successfully',
  })
});
