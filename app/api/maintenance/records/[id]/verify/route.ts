import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';

// Base URL for the backend server

export const PATCH = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {
    const { id } = await context.params;
    const body = await request.json();

    // Coarse gate only — the department rule needs the record loaded, so it lives in
    // `maintenanceController.verifyRecord`, which also takes the verifier's name from the token
    // rather than the body. Mirrors the safety-inspection verify route.
    if (user.accessLevel !== 'super_admin' && user.accessLevel !== 'department_admin') {
      return NextResponse.json(
        { success: false, message: 'Forbidden - only administrators can verify maintenance records' },
        { status: 403 }
      );
    }

    // Forward request to backend server
    const response = await fetch(`${SERVER_BASE_URL}/api/maintenance/records/${id}/verify`, {
      method: 'PATCH',
      headers: {
        ...authHeader(request),
        'Content-Type': 'application/json',
        'X-User-Department': user?.department || 'General',
        'X-User-Name': user?.name || 'Test User',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to verify maintenance record' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, { status: 200 });
  }
});
