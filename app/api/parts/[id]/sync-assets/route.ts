import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB from '@/lib/mongodb';
import { syncPartToAssetBOMs } from '@/lib/asset-bom-db';
import type { PartLinkInput } from '@/lib/asset-bom-db';

/**
 * POST /api/parts/[id]/sync-assets
 * Mirror a part's linked assets into those assets' BOM arrays (manual repair path —
 * the Sync button). Direct-DB, replaces the old self-HTTP per-asset loop.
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

    const { id: partId } = await context.params;
    const body = await request.json();

    const {
      partNumber,
      partName,
      department,
      linkedAssets
    } = body as { partNumber?: string; partName?: string; department?: string; linkedAssets?: PartLinkInput[] };

    if (!partNumber || !partName || !department) {
      return NextResponse.json(
        { success: false, message: 'Part number, name, and department are required for sync' },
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

    console.log(`[SYNC API] Starting part asset sync for part ${partName} by user ${user.name}`);

    const syncResult = await syncPartToAssetBOMs(
      { partId, partNumber, partName },
      linkedAssets || [],
    );

    const success = syncResult.skippedItems.length === 0 || syncResult.syncedItems > 0;
    const message = success
      ? `Part asset sync completed. Synced: ${syncResult.syncedItems}, Skipped: ${syncResult.skippedItems.length}`
      : `Part asset sync failed. Errors: ${syncResult.skippedItems.length}`;

    return NextResponse.json({
      success,
      message,
      data: {
        partId,
        partNumber,
        partName,
        syncedItems: syncResult.syncedItems,
        skippedItems: syncResult.skippedItems.length,
        errors: syncResult.skippedItems.length > 0 ? syncResult.skippedItems : undefined
      }
    }, {
      status: success ? 200 : 400
    });

  }
});
