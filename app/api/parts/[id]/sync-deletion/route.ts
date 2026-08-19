import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB from '@/lib/mongodb';
import { removePartFromAssetBOMs } from '@/lib/asset-bom-db';

/**
 * POST /api/parts/[id]/sync-deletion
 * Remove a deleted part from all asset BOMs. Direct-DB single update — replaces the
 * old per-asset fetch-then-PUT loop. Matches by partNumber across ALL assets, so it
 * also heals BOM rows the old sync missed.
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

    const { partNumber, partName, department } = body;

    if (!partNumber || !partName || !department) {
      return NextResponse.json(
        { success: false, message: 'Part number, name, and department are required for deletion sync' },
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

    const syncedAssets = await removePartFromAssetBOMs(partNumber);

    const message = `Part deletion sync completed. Updated ${syncedAssets} assets`;
    console.log(`[DELETION SYNC] Completed for part ${partName}: ${message}`);

    return NextResponse.json({
      success: true,
      message,
      data: {
        partId,
        partNumber,
        partName,
        syncedAssets,
        skippedAssets: 0,
        errors: undefined
      }
    }, { status: 200 });

  }
});
