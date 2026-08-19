import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB from '@/lib/mongodb';
import Location from '@/models/Location';
import { fetchAllPages } from '@/lib/fetch-all-pages';

// Helper function to fetch assets for a location
async function fetchAssetsForLocation(request: NextRequest, locationName: string) {
  try {
    // Extract authentication token from the incoming request
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '') ||
                  request.cookies.get('auth-token')?.value;

    if (!token) {
      console.warn('No authentication token available for asset fetching');
      return [];
    }

    // Every asset at this location must be listed, and the list endpoint caps page size.
    return await fetchAllPages<any>(async (page, limit) => {
      const response = await fetch(
        `${request.nextUrl.origin}/api/assets?location=${encodeURIComponent(locationName)}&page=${page}&limit=${limit}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        console.warn(`Failed to fetch assets for location: ${response.status} ${response.statusText}`);
        return { items: [], totalPages: 1 };
      }

      const data = await response.json();
      return {
        items: data.data?.assets || [],
        totalPages: data.data?.pagination?.totalPages ?? 1,
      };
    });
  } catch (error) {
    console.error('Error fetching assets for location:', error);
    return [];
  }
}

export const GET = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess}) => {
  {
    const { id } = await context.params;



    // Find location by ID
    const location = await Location.findById(id).lean() as any;
    
    if (!location) {
      return NextResponse.json(
        { success: false, message: 'Location not found' },
        { status: 404 }
      );
    }

    // Check if user has access to this location's department (unless super_admin or no auth)
    if (!canAccess(location.department)) {
      return NextResponse.json(
        { success: false, message: 'Access denied - Location belongs to different department' },
        { status: 403 }
      );
    }

    // Fetch linked assets for this location
    const linkedAssets = await fetchAssetsForLocation(request, location.name);

    // Calculate total asset value
    const totalAssetValue = linkedAssets.reduce((sum: number, asset: any) => {
      return sum + (asset.currentValue || asset.purchasePrice || 0);
    }, 0);

    // Transform _id to id for frontend compatibility and add asset data
    const transformedLocation = {
      ...location,
      id: location._id,
      _id: undefined,
      linkedAssets: linkedAssets.map((asset: any) => ({
        id: asset.id || asset._id,
        assetName: asset.assetName,
        assetCode: asset.assetCode,
        category: asset.category,
        status: asset.statusText || asset.status || 'Unknown',
        condition: asset.condition,
        purchasePrice: asset.purchasePrice || 0,
        currentValue: asset.currentValue || asset.purchasePrice || 0,
        location: asset.location,
        department: asset.department,
        assignedTo: asset.assignedTo || '',
        lastMaintenanceDate: asset.lastMaintenanceDate || '',
        nextMaintenanceDate: asset.nextMaintenanceDate || '',
        createdAt: asset.createdAt
      })),
      assetCount: linkedAssets.length,
      totalAssetValue: totalAssetValue
    };

    return NextResponse.json({
      success: true,
      data: transformedLocation,
      message: 'Location retrieved successfully'
    }, { status: 200 });
  }
});

export const PUT = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess}) => {
  {
    const { id } = await context.params;


    const body = await request.json();


    // First, get the existing location to check permissions
    const existingLocation = await Location.findById(id);
    
    if (!existingLocation) {
      return NextResponse.json(
        { success: false, message: 'Location not found' },
        { status: 404 }
      );
    }
    
    // Check if user has access to this location's department (unless super_admin or no auth)
    if (!canAccess(existingLocation.department)) {
      return NextResponse.json(
        { success: false, message: 'Access denied - Location belongs to different department' },
        { status: 403 }
      );
    }

    // Prevent non-super_admin users from changing department
    if (body.department && !canAccess(body.department)) {
      return NextResponse.json(
        { success: false, message: 'Cannot change location department' },
        { status: 403 }
      );
    }

    // Add update information (if user is authenticated)
    if (user) {
      body.updatedBy = user.name;
      body.updatedById = user.id;
    }

    // Update the location
    const updatedLocation = await Location.findByIdAndUpdate(
      id,
      body,
      { new: true, runValidators: true }
    );

    return NextResponse.json({
      success: true,
      data: updatedLocation,
      message: 'Location updated successfully'
    }, { status: 200 });
  }
});

export const DELETE = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess}) => {
  {
    const { id } = await context.params;



    // First, get the existing location to check permissions
    const existingLocation = await Location.findById(id);
    
    if (!existingLocation) {
      return NextResponse.json(
        { success: false, message: 'Location not found' },
        { status: 404 }
      );
    }
    
    // Check if user has access to this location's department (unless super_admin or no auth)
    if (!canAccess(existingLocation.department)) {
      return NextResponse.json(
        { success: false, message: 'Access denied - Location belongs to different department' },
        { status: 403 }
      );
    }

    // Delete the location
    await Location.findByIdAndDelete(id);

    return NextResponse.json({
      success: true,
      message: 'Location deleted successfully'
    }, { status: 200 });
  }
}); 