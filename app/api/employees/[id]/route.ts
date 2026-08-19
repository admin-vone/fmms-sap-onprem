import { NextRequest, NextResponse } from 'next/server';
import Employee from '@/models/Employee';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext, invalidateAuthCache } from '@/lib/auth-helpers';
import { SERVER_BASE_URL as SERVER_API_URL } from '@/lib/http/server-url';


/** Token forwarded to Express, which authenticates the proxied call independently. */
function getToken(request: NextRequest): string | undefined {
  const authHeader = request.headers.get('authorization');
  return authHeader?.replace('Bearer ', '') || request.cookies.get('auth-token')?.value;
}

export const GET = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess }) => {
  {
    const { id } = await context.params;

    // Department guard: this route proxies to Express, which does NOT scope by department, so a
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


    const response = await fetch(`${SERVER_API_URL}/api/employees/${id}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(getToken(request) ? { 'Authorization': `Bearer ${getToken(request)}` } : {}),
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to fetch employee' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  }
});

export const PUT = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {
    const { id } = await context.params;
    const body = await request.json();

    if (user.accessLevel !== 'super_admin' && user.accessLevel !== 'department_admin') {
      return NextResponse.json(
        { success: false, message: 'Only administrators can update employees' },
        { status: 403 }
      );
    }

    const response = await fetch(`${SERVER_API_URL}/api/employees/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(getToken(request) ? { 'Authorization': `Bearer ${getToken(request)}` } : {}),
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to update employee' },
        { status: response.status }
      );
    }

    // A role/department change must take effect now, not after the auth cache TTL.
    invalidateAuthCache(id);

    const data = await response.json();
    return NextResponse.json(data);
  }
});

export const DELETE = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {
    const { id } = await context.params;

    // Super admin only (owner ruling, 29 Jul). A department admin raises a delete request for a
    // super admin to action; that workflow is a separate build, so until it lands the employees page
    // hides the Delete control from department admins rather than letting them meet this 403.
    if (user.accessLevel !== 'super_admin') {
      return NextResponse.json(
        { success: false, message: 'Only a super admin can delete employees' },
        { status: 403 }
      );
    }

    const response = await fetch(`${SERVER_API_URL}/api/employees/${id}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...(getToken(request) ? { 'Authorization': `Bearer ${getToken(request)}` } : {}),
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to delete employee' },
        { status: response.status }
      );
    }

    // Revoke the deleted employee's cached authorization immediately.
    invalidateAuthCache(id);

    const data = await response.json();
    return NextResponse.json(data);
  }
}); 