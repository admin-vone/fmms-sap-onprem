import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import { syncBOMToParts } from '@/lib/asset-bom-db';
import type { BOMItemInput } from '@/lib/asset-bom-db';

/**
 * POST /api/assets/[id]/sync-parts
 * Sync asset BOM to parts inventory (manual repair path — the Sync button).
 * Runs the same transactional direct-DB sync the asset create/update routes use;
 * useful for repairing legacy divergence from the old browser-side sync era.
 */
export const POST = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess }) => {
  {

    // Only admins can perform sync operations
    if (user.accessLevel !== 'super_admin' && user.accessLevel !== 'department_admin') {
      return NextResponse.json(
        { success: false, message: 'Unauthorized - Insufficient permissions for sync operations' },
        { status: 403 }
      );
    }

    const { id: assetId } = await context.params;
    const body = await request.json();

    const {
      assetName,
      department,
      partsBOM
    } = body as { assetName?: string; department?: string; partsBOM?: BOMItemInput[] };

    if (!assetName || !department) {
      return NextResponse.json(
        { success: false, message: 'Asset name and department are required for sync' },
        { status: 400 }
      );
    }

    // Department-based access control
    if (!canAccess(department)) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized - Access denied to this department' },
        { status: 403 }
      );
    }

    console.log(`[SYNC API] Starting asset BOM sync for asset ${assetName} by user ${user.name}`);

    const session = await mongoose.startSession();
    try {
      let syncResult;
      await session.withTransaction(async () => {
        syncResult = await syncBOMToParts(
          { assetId, assetName, department },
          partsBOM || [],
          session,
        );
      });

      console.log(`[SYNC API] Asset BOM sync completed: ${syncResult!.syncedItems} synced`);

      return NextResponse.json({
        success: true,
        message: `Asset BOM sync completed. Synced: ${syncResult!.syncedItems}, Skipped: ${syncResult!.skippedItems.length}`,
        data: {
          assetId,
          assetName,
          syncedItems: syncResult!.syncedItems,
          skippedItems: syncResult!.skippedItems.length,
          errors: syncResult!.skippedItems.length > 0
            ? syncResult!.skippedItems.map((s: string) => `Skipped BOM item: ${s}`)
            : undefined
        }
      }, { status: 200 });
    } catch (syncError) {
      const detail = syncError instanceof Error ? syncError.message : 'Unknown error';
      console.error(`[SYNC API] Asset BOM sync failed: ${detail}`);
      return NextResponse.json({
        success: false,
        message: `Asset BOM sync failed: ${detail}`,
        data: { assetId, assetName, syncedItems: 0, skippedItems: 0, errors: [detail] }
      }, { status: 400 });
    } finally {
      await session.endSession();
    }

  }
});
