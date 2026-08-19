import { NextRequest, NextResponse } from 'next/server'
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers'
import type { SafetyInspectionStats } from '@/types/safety-inspection'
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';


// Helper function to determine if schedule is overdue
function isOverdue(nextDueDate: string): boolean {
  const today = new Date()
  const dueDate = new Date(nextDueDate)
  return dueDate < today
}

// Base URL for the backend server

export const GET = withAuth(async ({ request, user }) => {
  {

    // Express mounts this as `/schedules/stats` (server/src/routes/safetyInspectionRoutes.ts:35).
    // This used to call `/stats`, which 404s — so the page silently fell back to computing the tiles
    // from whatever schedules it had loaded, and it only loads the FIRST 50. The tiles undercounted.
    const response = await fetch(`${SERVER_BASE_URL}/api/safety-inspection/schedules/stats`, {
      method: 'GET',
      headers: {
        ...authHeader(request),
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to fetch safety inspection statistics' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, { status: 200 });

  }
}); 