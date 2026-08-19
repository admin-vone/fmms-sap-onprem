import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';

// Base URL for the backend server

export const GET = withAuth(async ({ request, user, scopeParams }) => {
  {

    const { searchParams } = new URL(request.url);
    
    // Add department filter for non-super admin users (only if user is authenticated)
    scopeParams(searchParams);
    
    const queryString = searchParams.toString();
    const url = `${SERVER_BASE_URL}/api/assets/stats${queryString ? `?${queryString}` : ''}`;

    // Forward request to backend server
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        // Express authenticates on the Bearer token (lib/http/bearer.ts).
        ...authHeader(request),
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to fetch asset statistics' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, { status: 200 });
  }
}); 