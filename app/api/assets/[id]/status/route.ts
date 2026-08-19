import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { SERVER_BASE_URL } from '@/lib/http/server-url';


// Valid asset status values
const VALID_STATUSES = ['operational', 'maintenance', 'out-of-service', 'available', 'in stock', 'new'] as const;

export const PATCH = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess }) => {
  {
    const { id } = await context.params;


    const body = await request.json();
    const { status, remarks } = body;

    // Validate status
    if (!status || !VALID_STATUSES.includes(status)) {
      return NextResponse.json(
        { success: false, message: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}` },
        { status: 400 }
      );
    }

    // Extract JWT token from the request
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '') || 
                  request.cookies.get('auth-token')?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, message: 'Authentication required' },
        { status: 401 }
      );
    }

    // First, get the existing asset to check permissions
    const existingAssetResponse = await fetch(`${SERVER_BASE_URL}/api/assets/${id}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!existingAssetResponse.ok) {
      return NextResponse.json(
        { success: false, message: 'Asset not found' },
        { status: 404 }
      );
    }

    const existingAssetData = await existingAssetResponse.json();
    
    // Check if user has access to this asset's department (unless super admin)
    if (!canAccess(existingAssetData.data?.department)) {
      return NextResponse.json(
        { success: false, message: 'Access denied - Asset belongs to different department' },
        { status: 403 }
      );
    }

    // Prepare the status update payload
    const updatePayload = {
      statusText: status, // Backend expects statusText field
      updatedBy: user.name,
      lastUpdatedAt: new Date().toISOString(),
      // Add status change log entry if remarks provided
      ...(remarks && {
        statusChangeLog: {
          previousStatus: existingAssetData.data?.statusText,
          newStatus: status,
          changedBy: user.name,
          changedAt: new Date().toISOString(),
          remarks: remarks
        }
      })
    };

    // Forward request to backend server with only status update
    const response = await fetch(`${SERVER_BASE_URL}/api/assets/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'x-user-id': user.id,
        'x-user-name': user.name,
        'x-user-email': user.email,
        'x-user-department': user.department,
        'x-user-role': user.role === 'super_admin' ? 'admin' : user.role === 'department_admin' ? 'manager' : 'technician',
      },
      body: JSON.stringify(updatePayload),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to update asset status' },
        { status: response.status }
      );
    }

    const result = await response.json();
    
    // Return success response
    return NextResponse.json({
      success: true,
      message: `Asset status updated to "${status}" successfully`,
      data: {
        id: id,
        previousStatus: existingAssetData.data?.statusText,
        newStatus: status,
        updatedBy: user.name,
        updatedAt: new Date().toISOString(),
        remarks: remarks
      }
    }, { status: 200 });

  }
});
