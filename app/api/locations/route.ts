import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { escapeRegex } from '@/lib/escape-regex';
import { capPageSize } from '@/lib/pagination';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB from '@/lib/mongodb';
import Location from '@/models/Location';
import { fetchAssetCountsByLocation } from '@/lib/locations-db';

export const GET = withAuth(async ({ request, user, scope }) => {
  {

    const { searchParams } = new URL(request.url);
    
    // Parse query parameters
    const page = parseInt(searchParams.get('page') || '1');
    const limit = capPageSize(searchParams.get('limit'), 10);
    const search = searchParams.get('search') || '';
    const type = searchParams.get('type') || '';
    const status = searchParams.get('status') || '';
    const department = searchParams.get('department') || '';
    const parentLocation = searchParams.get('parentLocation') || '';
    const assetCountRange = searchParams.get('assetCountRange') || '';
    
    // Build filter query with department filtering for non-super admins
    const filter: any = {};
    
    // Apply department filter for non-super admin users (only if user is authenticated)
    Object.assign(filter, scope({}));
    if (user.accessLevel === 'super_admin' && department && department !== 'all') filter.department = department;
    
    // Apply search filter
    if (search) {
      filter.$or = [
        { name: { $regex: escapeRegex(search), $options: 'i' } },
        { code: { $regex: escapeRegex(search), $options: 'i' } },
        { description: { $regex: escapeRegex(search), $options: 'i' } }
      ];
    }
    
    // Apply type filter if provided
    if (type && type !== 'all') {
      filter.type = type;
    }
    
    // Apply status filter if provided
    if (status && status !== 'all') {
      filter.status = status;
    }

    if (parentLocation && parentLocation !== 'all') {
      filter.parentLocation = parentLocation;
    }

    if (assetCountRange && assetCountRange !== 'all') {
      if (assetCountRange === '0') {
        filter.assetCount = 0;
      } else if (assetCountRange === '1-5') {
        filter.assetCount = { $gte: 1, $lte: 5 };
      } else if (assetCountRange === '6-10') {
        filter.assetCount = { $gte: 6, $lte: 10 };
      } else if (assetCountRange === '11-20') {
        filter.assetCount = { $gte: 11, $lte: 20 };
      } else if (assetCountRange === '20+') {
        filter.assetCount = { $gte: 20 };
      }
    }

    // Calculate skip for pagination
    const skip = (page - 1) * limit;

    // Execute query with pagination
    const [locations, totalCount] = await Promise.all([
      Location.find(filter)
        .sort({ name: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Location.countDocuments(filter)
    ]);

    // Fetch asset counts from the backend server with authentication
    // This is non-blocking - if it fails, locations will still be returned with assetCount: 0
    const assetCounts = await fetchAssetCountsByLocation(request);

    // Transform _id to id for frontend compatibility and update asset counts
    const transformedLocations = locations.map(location => ({
      ...location,
      id: location._id,
      _id: undefined,
      assetCount: assetCounts[location.name] || 0 // Use location name to match assets
    }));

    // Calculate pagination metadata
    const totalPages = Math.ceil(totalCount / limit);
    const hasNext = page < totalPages;
    const hasPrevious = page > 1;

    return NextResponse.json({
      success: true,
      data: {
        locations: transformedLocations,
        pagination: {
          currentPage: page,
          totalPages,
          totalCount,
          hasNext,
          hasPrevious
        }
      },
      message: 'Locations retrieved successfully'
    });

  }
});

export const POST = withAuth(async ({ request, user, scope }) => {
  {


    const body = await request.json();
    
    // Validate required fields
    if (!body.name || !body.code || !body.type || !body.department) {
      return NextResponse.json(
        { success: false, message: 'Location name, code, type, and department are required' },
        { status: 400 }
      );
    }

    // Add created by information
    body.createdBy = user.name;
    body.createdById = user.id;

    // Create new location
    const location = new Location(body);
    await location.save();

    return NextResponse.json({
      success: true,
      data: location,
      message: 'Location created successfully'
    }, { status: 201 });

  }
}); 