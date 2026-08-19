import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';

// Base URL for the backend server

export const GET = withAuth(async ({ request, user }) => {
  {

    // Forward request to backend server
    const response = await fetch(`${SERVER_BASE_URL}/api/maintenance/stats`, {
      method: 'GET',
      headers: {
        ...authHeader(request),
        'Content-Type': 'application/json',
        'X-User-Department': user?.department || 'General',
        'X-User-Name': user?.name || 'Test User',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to fetch maintenance statistics' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, { status: 200 });
  }
});
