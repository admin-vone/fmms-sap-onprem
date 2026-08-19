import { NextResponse } from 'next/server'
import { withAuth } from '@/lib/http/with-auth';
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';

/**
 * The inspection history of one schedule.
 *
 * Until 14 Jul this route never touched the database: it held
 * `let records = [...sampleSafetyInspectionRecords]` at module scope and filtered, sorted and
 * paginated that hardcoded array as its response — so the history panel on every safety schedule
 * showed fabricated inspections, violations and compliance scores as if they were real.
 *
 * It now proxies to Express like every sibling route, passing `scheduleId` as a filter.
 */
export const GET = withAuth<{ params: Promise<{ scheduleId: string }> }>(
  async ({ request, context, scopeParams }) => {
    const { scheduleId } = await context.params;
    const { searchParams } = new URL(request.url);

    // FORCE the department for non-super-admins — same rule as the records list route.
    scopeParams(searchParams);

    // The path segment is the filter; a caller must not be able to override it with a query param.
    searchParams.set('scheduleId', scheduleId);

    const url = `${SERVER_BASE_URL}/api/safety-inspection/records?${searchParams.toString()}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        ...authHeader(request),
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        {
          success: false,
          message: errorData.message || 'Failed to fetch safety inspection records',
        },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, { status: 200 });
  }
);
