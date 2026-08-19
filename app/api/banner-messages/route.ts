import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { capPageSize } from '@/lib/pagination';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB from '@/lib/mongodb';
import BannerMessage from '@/models/BannerMessage';

export const GET = withAuth(async ({ request, user }) => {
  {


    // Extract query parameters
    const { searchParams } = new URL(request.url);
    const limit = capPageSize(searchParams.get('limit'), 50);
    const isActive = searchParams.get('isActive');

    // Build query
    let query: any = {};
    
    // Filter by active status if specified
    if (isActive !== null && isActive !== undefined) {
      query.isActive = isActive === 'true';
    }

    // Fetch banner messages sorted by priority (desc) and creation date (desc)
    const bannerMessages = await BannerMessage.find(query)
      .sort({ priority: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    // Transform the data to match frontend interface
    const transformedMessages = bannerMessages.map(msg => ({
      id: msg._id.toString(),
      text: msg.text,
      isActive: msg.isActive,
      priority: msg.priority,
      createdBy: msg.createdBy,
      createdByName: msg.createdByName,
      createdAt: msg.createdAt.toISOString(),
      updatedAt: msg.updatedAt.toISOString(),
    }));

    console.log(`🎌 [BANNER-API] Fetched ${transformedMessages.length} banner messages`);

    return NextResponse.json({
      success: true,
      bannerMessages: transformedMessages,
      total: transformedMessages.length
    });

  }
});

export const POST = withAuth(async ({ request, user }) => {
  {

    // Check if user has admin permissions
    if (user.accessLevel !== 'super_admin' && user.accessLevel !== 'department_admin') {
      return NextResponse.json(
        { success: false, message: 'Insufficient permissions. Only administrators can create banner messages.' },
        { status: 403 }
      );
    }


    // Parse request body
    const body = await request.json();
    const { text, priority, isActive } = body;

    // Validate input
    if (!text || text.trim().length === 0) {
      return NextResponse.json(
        { success: false, message: 'Banner text is required' },
        { status: 400 }
      );
    }

    if (text.length > 200) {
      return NextResponse.json(
        { success: false, message: 'Banner text must be less than 200 characters' },
        { status: 400 }
      );
    }

    if (priority && (priority < 1 || priority > 10)) {
      return NextResponse.json(
        { success: false, message: 'Priority must be between 1 and 10' },
        { status: 400 }
      );
    }

    // Create new banner message
    const bannerMessage = new BannerMessage({
      text: text.trim(),
      priority: priority || 5,
      isActive: isActive !== undefined ? isActive : true,
      createdBy: user.id,
      createdByName: user.name,
    });

    const savedBanner = await bannerMessage.save();

    // Transform the saved data to match frontend interface
    const transformedBanner = {
      id: (savedBanner._id as any).toString(),
      text: savedBanner.text,
      isActive: savedBanner.isActive,
      priority: savedBanner.priority,
      createdBy: savedBanner.createdBy,
      createdByName: savedBanner.createdByName,
      createdAt: savedBanner.createdAt.toISOString(),
      updatedAt: savedBanner.updatedAt.toISOString(),
    };

    console.log(`🎌 [BANNER-API] Created new banner message: ${text.substring(0, 50)}...`);

    return NextResponse.json({
      success: true,
      message: 'Banner message created successfully',
      bannerMessage: transformedBanner
    }, { status: 201 });

  }
});
