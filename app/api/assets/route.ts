import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import { syncBOMToParts } from '@/lib/asset-bom-db';
import { SERVER_BASE_URL } from '@/lib/http/server-url';

// Base URL for the backend server

export const GET = withAuth(async ({ request, user }) => {
  {
    // Extract JWT token from the request
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '') || 
                  request.cookies.get('auth-token')?.value;


    const { searchParams } = new URL(request.url);
    
    // Forward all query parameters to the backend
    const queryString = searchParams.toString();
    const url = `${SERVER_BASE_URL}/api/assets${queryString ? `?${queryString}` : ''}`;

    // Forward the JWT token to the backend
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to fetch assets' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, { status: 200 });
  }
});

export const POST = withAuth(async ({ request, user }) => {
  {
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

    // Validate required fields
    if (!body.assetName || !body.category) {
      return NextResponse.json(
        { success: false, message: 'Asset name and category are required' },
        { status: 400 }
      );
    }

    // Forward request to backend server
    const response = await fetch(`${SERVER_BASE_URL}/api/assets`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to create asset' },
        { status: response.status }
      );
    }

    const result = await response.json();
    const createdAssetId: string | undefined = result?.data?.id?.toString();

    // BOM → parts sync, server-side and atomic. The browser used to do this with
    // per-part HTTP calls AFTER the asset committed (tab close = permanent
    // divergence, and the creation flow always passed assetId 'unknown'). Now the
    // same request that creates the asset creates/links every BOM part in ONE Mongo
    // transaction — and if that fails, the just-created asset is deleted again
    // (owner decision: creation is all-or-nothing).
    if (createdAssetId && Array.isArray(body.partsBOM) && body.partsBOM.length > 0) {

      const session = await mongoose.startSession();
      try {
        let bomSync;
        await session.withTransaction(async () => {
          bomSync = await syncBOMToParts(
            {
              assetId: createdAssetId,
              assetName: body.assetName,
              department: body.department || user.department,
            },
            body.partsBOM,
            session,
          );
        });
        return NextResponse.json({ ...result, bomSync }, { status: 201 });
      } catch (syncError) {
        const detail = syncError instanceof Error ? syncError.message : 'BOM sync failed';
        console.error('Asset BOM sync failed, compensating by deleting asset', createdAssetId, detail);

        // Compensate: remove the asset so no half-created state survives.
        let compensated = false;
        try {
          const del = await fetch(`${SERVER_BASE_URL}/api/assets/${createdAssetId}`, {
            method: 'DELETE',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`,
            },
          });
          compensated = del.ok;
        } catch (delError) {
          console.error('Compensating delete failed for asset', createdAssetId, delError);
        }

        return NextResponse.json(
          {
            success: false,
            message: compensated
              ? 'Asset creation failed — its parts/BOM could not be synced, so the asset was not created'
              : `Asset creation partially failed: BOM sync failed AND cleanup failed — asset ${createdAssetId} may exist without its BOM parts. Use the Sync button after fixing the cause.`,
            details: [detail],
          },
          { status: compensated ? 400 : 500 }
        );
      } finally {
        await session.endSession();
      }
    }

    return NextResponse.json(result, { status: 201 });
  }
}); 