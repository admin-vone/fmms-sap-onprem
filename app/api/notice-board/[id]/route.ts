import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';

// Base URL for the backend server

export const GET = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {
    const { id } = await context.params;
    

    // Prepare headers with user context
    const headers: Record<string, string> = {
      // Express authenticates on the Bearer token; x-user-* headers are NOT auth (see lib/http/bearer.ts).
      ...authHeader(request),
      'Content-Type': 'application/json',
    };

    // Add user context headers if available
    if (user) {
      const roleForBackend =
        user.accessLevel === 'super_admin' || user.accessLevel === 'department_admin'
          ? 'admin'
          : user.role;

      headers['x-user-id'] = user.id;
      headers['x-user-name'] = user.name;
      headers['x-user-email'] = user.email;
      headers['x-user-department'] = user.department;
      headers['x-user-role'] = roleForBackend;
      headers['x-user-access-level'] = user.accessLevel;
      // Preserve original role in case backend evolves to use it
      headers['x-user-role-name'] = user.role;
    }

    // Forward request to backend server
    const response = await fetch(`${SERVER_BASE_URL}/api/notice-board/${id}`, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to fetch notice' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, { status: 200 });
  }
});

export const PUT = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {
    const { id } = await context.params;
    

    // Only super admins, department admins, or admin role can edit notices
    const hasEditPermission = 
      user.accessLevel === 'super_admin' || 
      user.accessLevel === 'department_admin' ||
      user.role === 'admin'; // Fallback for backward compatibility
    
    if (!hasEditPermission) {
      return NextResponse.json({ success: false, message: 'Insufficient permissions' }, { status: 403 });
    }
    
    const body = await request.json();

    // Sanitize payload for backend validation
    const sanitizedBody: Record<string, any> = { ...body };
    // Remove empty-string optional fields
    if (sanitizedBody.linkUrl === '') delete sanitizedBody.linkUrl;
    if (sanitizedBody.fileName === '') delete sanitizedBody.fileName;
    if (sanitizedBody.fileType === '') delete sanitizedBody.fileType;
    // Ensure arrays are omitted when empty for optional fields
    if (Array.isArray(sanitizedBody.targetDepartments) && sanitizedBody.targetDepartments.length === 0) {
      delete sanitizedBody.targetDepartments;
    }
    if (Array.isArray(sanitizedBody.targetRoles) && sanitizedBody.targetRoles.length === 0) {
      delete sanitizedBody.targetRoles;
    }
    if (Array.isArray(sanitizedBody.tags) && sanitizedBody.tags.length === 0) {
      // keep empty tags if backend allows; if not, uncomment next line
      // delete sanitizedBody.tags;
    }
    // Normalize expiresAt to ISO string if provided
    if (sanitizedBody.expiresAt) {
      try {
        const dateValue = new Date(sanitizedBody.expiresAt);
        if (!isNaN(dateValue.getTime())) {
          sanitizedBody.expiresAt = dateValue.toISOString();
        } else {
          delete sanitizedBody.expiresAt; // invalid date
        }
      } catch {
        delete sanitizedBody.expiresAt;
      }
    }
    // If type is text, ensure no link/file metadata is sent
    if (sanitizedBody.type === 'text') {
      delete sanitizedBody.linkUrl;
      delete sanitizedBody.fileName;
      delete sanitizedBody.fileType;
    }

    // Enhance the request body with user information for audit trail
    const enhancedBody = {
      ...sanitizedBody,
      // Add user information for tracking who made the update
      updatedBy: user.id,
      updatedByName: user.name,
      updatedByRole: user.role,
      updatedByEmail: user.email,
      updatedByDepartment: user.department,
      updatedByAccessLevel: user.accessLevel,
      // Add timestamp
      updatedAt: new Date().toISOString(),
    };



    // Prepare headers with user context
    const headers: Record<string, string> = {
      // Express authenticates on the Bearer token; the x-user-* headers below are context, NOT auth.
      // Omitting this returned 401 NO_TOKEN, and because the page also sent an undefined id the
      // failure was invisible: the dialog closed and the card disappeared while the record survived.
      ...authHeader(request),
      'Content-Type': 'application/json',
    };

    // Add user context headers if available
    if (user) {
      const roleForBackend =
        user.accessLevel === 'super_admin' || user.accessLevel === 'department_admin'
          ? 'admin'
          : user.role;

      headers['x-user-id'] = user.id;
      headers['x-user-name'] = user.name;
      headers['x-user-email'] = user.email;
      headers['x-user-department'] = user.department;
      headers['x-user-role'] = roleForBackend;
      headers['x-user-access-level'] = user.accessLevel;
      headers['x-user-role-name'] = user.role;
    }

    // Forward request to backend server
    const response = await fetch(`${SERVER_BASE_URL}/api/notice-board/${id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(enhancedBody),
    });

    const errorText = !response.ok ? await response.text().catch(() => '') : '';

    if (!response.ok) {
      let errorData: any = {};
      try {
        errorData = await response.json();
      } catch {
        errorData = { message: errorText || 'Unknown error' };
      }
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to update notice' },
        { status: response.status }
      );
    }

    const result = await response.json();
    return NextResponse.json(result, { status: 200 });
  }
});

export const DELETE = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {
    const { id } = await context.params;
    

    // Only super admins, department admins, or admin role can delete notices
    const hasDeletePermission = 
      user.accessLevel === 'super_admin' || 
      user.accessLevel === 'department_admin' ||
      user.role === 'admin'; // Fallback for backward compatibility
    
    if (!hasDeletePermission) {
      return NextResponse.json({ success: false, message: 'Insufficient permissions' }, { status: 403 });
    }

    // Prepare headers with user context
    const headers: Record<string, string> = {
      // Express authenticates on the Bearer token; the x-user-* headers below are context, NOT auth.
      // Omitting this returned 401 NO_TOKEN, and because the page also sent an undefined id the
      // failure was invisible: the dialog closed and the card disappeared while the record survived.
      ...authHeader(request),
      'Content-Type': 'application/json',
    };

    // Add user context headers if available
    if (user) {
      const roleForBackend =
        user.accessLevel === 'super_admin' || user.accessLevel === 'department_admin'
          ? 'admin'
          : user.role;

      headers['x-user-id'] = user.id;
      headers['x-user-name'] = user.name;
      headers['x-user-email'] = user.email;
      headers['x-user-department'] = user.department;
      headers['x-user-role'] = roleForBackend;
      headers['x-user-access-level'] = user.accessLevel;
      headers['x-user-role-name'] = user.role;
    }

    // Forward request to backend server
    const response = await fetch(`${SERVER_BASE_URL}/api/notice-board/${id}`, {
      method: 'DELETE',
      headers,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to delete notice' },
        { status: response.status }
      );
    }

    const result = await response.json();
    return NextResponse.json(result, { status: 200 });
  }
});

// PATCH method removed - use dedicated /publish route for publish/unpublish operations
// This keeps the API clean and follows RESTful conventions