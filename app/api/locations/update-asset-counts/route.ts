import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { updateAllLocationAssetCounts } from '@/lib/locations-db';

// API endpoint to manually update asset counts for all locations
export const POST = withAuth(async ({ request, user }) => {
  {

    // Only super admins can trigger this operation
    if (user.accessLevel !== 'super_admin') {
      return NextResponse.json(
        { success: false, message: 'Access denied - Only super admins can update asset counts' },
        { status: 403 }
      );
    }

    const success = await updateAllLocationAssetCounts(request);

    if (success) {
      return NextResponse.json({
        success: true,
        message: 'Asset counts updated successfully for all locations'
      });
    } else {
      return NextResponse.json(
        { success: false, message: 'Failed to update asset counts' },
        { status: 500 }
      );
    }

  }
});
