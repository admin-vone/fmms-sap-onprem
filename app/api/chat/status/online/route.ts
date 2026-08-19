import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';

// Base URL for the backend server

export const POST = withAuth(async ({ request, user }) => {
  {

    // Forward request to backend server with user context headers
    const response = await fetch(`${SERVER_BASE_URL}/api/chat/status/online`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Express authenticates on the Bearer token; x-user-* headers are NOT auth (lib/http/bearer.ts).
        ...authHeader(request),
        // The `|| 'test-user-id'` / `'Test User'` / `'test@example.com'` fallbacks that used to be here
        // were dead — withAuth guarantees `user` — but they were a fabricated identity waiting to happen.
        'x-user-id': user.id,
        'x-user-name': user.name,
        'x-user-email': user.email,
        'x-user-department': user.department,
        'x-user-role': user.role === 'super_admin' ? 'admin' : user.role === 'department_admin' ? 'manager' : 'technician',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to update online status' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, { status: 200 });
  }
});
