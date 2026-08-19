import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import { syncBOMToParts, removeAllBOMLinks } from '@/lib/asset-bom-db';
import { SERVER_BASE_URL } from '@/lib/http/server-url';

// Base URL for the backend server

export const GET = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess}) => {
  {
    const { id } = await context.params;

    // Extract JWT token from the request
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '') || 
                  request.cookies.get('auth-token')?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, message: 'Authentication required', code: 'NO_TOKEN' },
        { status: 401 }
      );
    }


    // Forward request to backend server with JWT token
    const response = await fetch(`${SERVER_BASE_URL}/api/assets/${id}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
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
        { success: false, message: errorData.message || 'Failed to fetch asset' },
        { status: response.status }
      );
    }

    const data = await response.json();
    
    // Check if user has access to this asset's department (unless super admin or no auth)
    if (!canAccess(data.data?.department)) {
      return NextResponse.json(
        { success: false, message: 'Access denied - Asset belongs to different department' },
        { status: 403 }
      );
    }

    return NextResponse.json(data, { status: 200 });
  }
});

export const PUT = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess}) => {
  {
    const { id } = await context.params;

    // Extract JWT token from the request
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '') || 
                  request.cookies.get('auth-token')?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, message: 'Authentication required', code: 'NO_TOKEN' },
        { status: 401 }
      );
    }


    const body = await request.json();

    // First, get the existing asset to check permissions
    const existingAssetResponse = await fetch(`${SERVER_BASE_URL}/api/assets/${id}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'x-user-id': user.id,
        'x-user-name': user.name,
        'x-user-email': user.email,
        'x-user-department': user.department,
        'x-user-role': user.role === 'super_admin' ? 'admin' : user.role === 'department_admin' ? 'manager' : 'technician',
      },
    });

    if (!existingAssetResponse.ok) {
      return NextResponse.json(
        { success: false, message: 'Asset not found' },
        { status: 404 }
      );
    }

    const existingAssetData = await existingAssetResponse.json();
    
    // Check if user has access to this asset's department (unless super admin or no auth)
    if (!canAccess(existingAssetData.data?.department)) {
      return NextResponse.json(
        { success: false, message: 'Access denied - Asset belongs to different department' },
        { status: 403 }
      );
    }

    // Prevent non-super admin users from changing department
    if (body.department && !canAccess(body.department)) {
      return NextResponse.json(
        { success: false, message: 'Cannot change asset department' },
        { status: 403 }
      );
    }

    // Add update information (if user is authenticated)
    if (user) {
      body.updatedBy = user.name;
      body.updatedById = user.id;
    }

    // Forward request to backend server with JWT token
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
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to update asset' },
        { status: response.status }
      );
    }

    const result = await response.json();

    // BOM → parts sync, server-side and atomic (previously the browser did this
    // after the fact, and BOM-item removals were never unlinked). Unlike creation,
    // an edit COMMITS even if the sync fails — deleting an edited asset is not a
    // safe compensation — so a sync failure is reported in the response instead.
    if (Array.isArray(body.partsBOM) && body.partsBOM.length > 0) {
      const session = await mongoose.startSession();
      try {
        let bomSync;
        await session.withTransaction(async () => {
          bomSync = await syncBOMToParts(
            {
              assetId: id,
              assetName: body.assetName || existingAssetData.data?.assetName || '',
              department: body.department || existingAssetData.data?.department || user.department,
            },
            body.partsBOM,
            session,
          );
        });
        return NextResponse.json({ ...result, bomSync }, { status: 200 });
      } catch (syncError) {
        const detail = syncError instanceof Error ? syncError.message : 'BOM sync failed';
        console.error('Asset BOM sync failed after update of asset', id, detail);
        return NextResponse.json({
          ...result,
          message: `Asset updated, but its parts/BOM sync failed: ${detail}. Use the Sync button to retry.`,
          bomSync: { success: false, errors: [detail] },
        }, { status: 200 });
      } finally {
        await session.endSession();
      }
    }

    return NextResponse.json(result, { status: 200 });
  }
});

export const DELETE = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess}) => {
  {
    const { id } = await context.params;

    // Extract JWT token from the request
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '') || 
                  request.cookies.get('auth-token')?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, message: 'Authentication required', code: 'NO_TOKEN' },
        { status: 401 }
      );
    }


    // First, get the existing asset to check permissions
    const existingAssetResponse = await fetch(`${SERVER_BASE_URL}/api/assets/${id}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'x-user-id': user.id,
        'x-user-name': user.name,
        'x-user-email': user.email,
        'x-user-department': user.department,
        'x-user-role': user.role === 'super_admin' ? 'admin' : user.role === 'department_admin' ? 'manager' : 'technician',
      },
    });

    if (!existingAssetResponse.ok) {
      return NextResponse.json(
        { success: false, message: 'Asset not found' },
        { status: 404 }
      );
    }

    const existingAssetData = await existingAssetResponse.json();
    
    // Check if user has access to this asset's department (unless super admin or no auth)
    if (!canAccess(existingAssetData.data?.department)) {
      return NextResponse.json(
        { success: false, message: 'Access denied - Asset belongs to different department' },
        { status: 403 }
      );
    }

    // Forward request to backend server with JWT token
    const response = await fetch(`${SERVER_BASE_URL}/api/assets/${id}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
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
        { success: false, message: errorData.message || 'Failed to delete asset' },
        { status: response.status }
      );
    }

    const result = await response.json();

    // The asset is gone (soft-deleted) — remove its link from every part, or the
    // parts keep dangling linkedAssets rows forever (nothing ever cleaned these up).
    try {
      const removed = await removeAllBOMLinks(id);
      if (removed > 0) {
        console.log(`[ASSET DELETE] Removed asset ${id} link from ${removed} part(s)`);
      }
    } catch (cleanupError) {
      // Non-fatal: the asset deletion already succeeded; stale links are repairable
      // via the Sync button and harmless to inventory quantities.
      console.error('Failed to clean part links for deleted asset', id, cleanupError);
    }

    return NextResponse.json(result, { status: 200 });
  }
}); 