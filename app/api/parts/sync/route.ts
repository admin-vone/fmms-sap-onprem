import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';


export const GET = withAuth(async ({ request, user }) => {
  {

    // Only super admins can sync parts
    if (user.accessLevel !== 'super_admin') {
      return NextResponse.json(
        { success: false, message: 'Insufficient permissions. Only super admins can sync parts.' },
        { status: 403 }
      );
    }

    // Set user headers for backend authentication
    const headers: Record<string, string> = {
      // Express authenticates on the Bearer token; x-user-* headers are NOT auth (see lib/http/bearer.ts).
      ...authHeader(request),
      'Content-Type': 'application/json',
      'x-user-id': user.id,
      'x-user-name': user.name,
      'x-user-email': user.email,
      'x-user-department': user.department,
      'x-user-role': 'admin', // Super admin maps to admin
    };

    const response = await fetch(`${SERVER_BASE_URL}/api/parts/sync`, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to sync parts' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, { status: 200 });
  }
});