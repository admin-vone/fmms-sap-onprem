import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';

// Base URL for the backend server

export const POST = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {
    
    // Ensure user is authenticated

    const { id } = await context.params;
    const body = await request.json();

    // Validate required fields
    if (!body.remarks) {
      return NextResponse.json(
        { success: false, message: 'Remarks are required' },
        { status: 400 }
      );
    }

    // Validate action if provided
    if (body.action) {
      const validActions = ['Created', 'Updated', 'Assigned', 'Comment', 'Status Change', 'Closed'];
      if (!validActions.includes(body.action)) {
        return NextResponse.json(
          { success: false, message: 'Invalid action value' },
          { status: 400 }
        );
      }
    }

    // Ensure we have proper user identification
    const userName = user.name || user.email || 'Unknown User';
    const userDepartment = user.department || 'General';


    // Forward request to backend server
    const response = await fetch(`${SERVER_BASE_URL}/api/tickets/${id}/activity`, {
      method: 'POST',
      headers: {
        // Express authenticates on the Bearer token (lib/http/bearer.ts).
        ...authHeader(request),
        'Content-Type': 'application/json',
        'X-User-Department': userDepartment,
        'X-User-Name': userName,
        'X-User-Id': user.id || '',
        'X-User-Email': user.email || '',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to add activity log' },
        { status: response.status }
      );
    }

    const result = await response.json();
    return NextResponse.json(result, { status: 201 });
  }
}); 