import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { escapeRegex } from '@/lib/escape-regex';
import { capPageSize } from '@/lib/pagination';
import { getUserContext } from '@/lib/auth-helpers';
import { connectToDatabase } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';

export const GET = withAuth(async ({ request, user, scope}) => {
  {

    // Connect to MongoDB
    const { db } = await connectToDatabase();
    
    // Parse query parameters
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = capPageSize(searchParams.get('limit'), 10);
    const search = searchParams.get('search') || '';
    const status = searchParams.get('status') || '';
    const department = searchParams.get('department') || '';
    const sortBy = searchParams.get('sortBy') || 'meetingDateTime';
    const sortOrder = searchParams.get('sortOrder') || 'desc';

    // Build filters
    const filters: any = {};

    // Department-based access control
    Object.assign(filters, scope({}));
    if (user.accessLevel === 'super_admin' && department && department !== 'all') filters.department = department;

    // Status filter
    if (status && status !== 'all') {
      filters.status = status;
    }

    // Search filter
    if (search) {
      const searchRegex = { $regex: escapeRegex(search), $options: 'i' };
      filters.$or = [
        { title: searchRegex },
        { purpose: searchRegex },
        { minutes: searchRegex },
        { createdByName: searchRegex },
      ];
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Build sort criteria
    const sortCriteria: any = {};
    sortCriteria[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Execute queries
    const [meetingMinutes, totalCount] = await Promise.all([
      db.collection('meetingminutes')
        .find(filters)
        .sort(sortCriteria)
        .skip(skip)
        .limit(limit)
        .toArray(),
      db.collection('meetingminutes').countDocuments(filters)
    ]);

    // Transform data and add permission flags
    const transformedData = meetingMinutes.map((mom: any) => ({
      id: mom._id.toString(),
      title: mom.title,
      department: mom.department,
      meetingDateTime: mom.meetingDateTime,
      purpose: mom.purpose,
      minutes: mom.minutes,
      createdBy: mom.createdBy,
      createdByName: mom.createdByName,
      attendees: mom.attendees || [],
      status: mom.status,
      tags: mom.tags || [],
      location: mom.location,
      duration: mom.duration,
      actionItems: mom.actionItems || [],
      attachments: mom.attachments || [],
      createdAt: mom.createdAt,
      updatedAt: mom.updatedAt,
      // Permission flags
      canEdit: user.accessLevel === 'super_admin' || 
              (user.accessLevel === 'department_admin' && mom.department === user.department) ||
              mom.createdBy === user.id,
      canDelete: user.accessLevel === 'super_admin' || 
                (user.accessLevel === 'department_admin' && mom.department === user.department) ||
                mom.createdBy === user.id,
    }));

    // Calculate pagination info
    const totalPages = Math.ceil(totalCount / limit);

    return NextResponse.json({
      success: true,
      data: {
        meetingMinutes: transformedData,
        pagination: {
          currentPage: page,
          totalPages,
          totalCount,
          hasNext: page < totalPages,
          hasPrevious: page > 1,
        }
      },
      message: 'Meeting minutes retrieved successfully'
    }, { status: 200 });

  }
}, { connect: false });

export const POST = withAuth(async ({ request, user, scope}) => {
  {
    const body = await request.json();
    

    // Connect to MongoDB
    const { db } = await connectToDatabase();

    // Validate required fields
    if (!body.title || !body.meetingDateTime || !body.purpose || !body.minutes) {
      return NextResponse.json(
        { success: false, message: 'Required fields are missing' },
        { status: 400 }
      );
    }

    // Pin the department for everyone except a super_admin — the same single rule as reads.
    Object.assign(body, scope({}));

    // Validate that the department exists if specified
    if (body.department) {
      const department = await db.collection('departments').findOne({ name: body.department });
      if (!department) {
        return NextResponse.json(
          { success: false, message: 'Invalid department specified' },
          { status: 400 }
        );
      }
    }

    // Debug logging for request body
    console.log('Meeting minutes creation request:', {
      title: body.title,
      attendees: body.attendees,
      attendeesLength: body.attendees?.length || 0,
      department: body.department,
      status: body.status,
      userInfo: { id: user.id, name: user.name, department: user.department }
    });

    // Prepare meeting minutes data
    const meetingMinutesData = {
      title: body.title,
      department: body.department || user.department,
      meetingDateTime: new Date(body.meetingDateTime),
      purpose: body.purpose,
      minutes: body.minutes,
      location: body.location || '',
      duration: body.duration || 60,
      attendees: body.attendees || [],
      actionItems: body.actionItems || [],
      tags: body.tags || [],
      attachments: body.attachments || [],
      status: body.status || 'draft',
      createdBy: user.id,
      createdByName: user.name,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    console.log('Meeting minutes data to be inserted:', {
      ...meetingMinutesData,
      attendeesCount: meetingMinutesData.attendees.length
    });

    // Insert into MongoDB
    const result = await db.collection('meetingminutes').insertOne(meetingMinutesData);

    // Fetch the created meeting minutes to return with proper formatting
    const createdMeetingMinutes = await db.collection('meetingminutes').findOne({ _id: result.insertedId });

    return NextResponse.json({
      success: true,
      message: 'Meeting minutes created successfully',
      data: {
        ...createdMeetingMinutes,
        id: createdMeetingMinutes?._id.toString(),
      }
    }, { status: 201 });

  }
});