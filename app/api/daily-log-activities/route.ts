import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { escapeRegex } from '@/lib/escape-regex';
import { capPageSize } from '@/lib/pagination';
import { getUserContext } from '@/lib/auth-helpers';
import { connectToDatabase } from '@/lib/mongodb';
import type { ActivityHistoryEntry } from '@/types/daily-log-activity';
import { createLogEntryServer, getActionDescription } from '@/lib/log-tracking';


export const GET = withAuth(async ({ request, user }) => {
  {

    // Connect to MongoDB
    const { db } = await connectToDatabase();

    const { searchParams } = new URL(request.url);
    
    // Parse query parameters
    const page = parseInt(searchParams.get('page') || '1');
    const limit = capPageSize(searchParams.get('limit'), 50);
    const search = searchParams.get('search');
    const status = searchParams.get('status');
    const priority = searchParams.get('priority');
    const department = searchParams.get('department');
    const downtimeType = searchParams.get('downtimeType');
    const hasDowntime = searchParams.get('hasDowntime');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const sortBy = searchParams.get('sortBy') || 'createdAt';
    const sortOrder = searchParams.get('sortOrder') === 'asc' ? 1 : -1;

    // Build the filter query
    const filter: any = {};

    // Access control based on user role and assignment
    if (user.accessLevel === 'super_admin') {
      // Super admin can see all activities, optionally filtered by department
      if (department && department !== 'all') {
        filter.departmentName = department;
      }
    } else if (user.accessLevel === 'department_admin') {
      // Department admin can see all activities in their department
      filter.departmentName = user.department;
    } else {
      // Normal users can only see activities assigned to them or in their department
      filter.$or = [
        { assignedTo: user.id }, // Activities assigned to them
        { attendedBy: user.id }, // Activities they are attending to (single attendee)
        { attendedBy: { $in: [user.id] } }, // Activities they are attending to (multiple attendees)
        { createdBy: user.id }, // Activities they created
        // Also include unassigned activities in their department for assignment purposes
        { 
          departmentName: user.department,
          $or: [
            { assignedTo: { $exists: false } },
            { assignedTo: null },
            { assignedTo: '' }
          ]
        }
      ];
    }

    // Apply additional filters
    if (search) {
      // Combine access control filter with search filter
      const searchFilter = {
        $or: [
          { area: { $regex: escapeRegex(search), $options: 'i' } },
          { assetName: { $regex: escapeRegex(search), $options: 'i' } },
          { natureOfProblem: { $regex: escapeRegex(search), $options: 'i' } },
          { commentsOrSolution: { $regex: escapeRegex(search), $options: 'i' } },
          { attendedByName: { $regex: escapeRegex(search), $options: 'i' } },
          { createdByName: { $regex: escapeRegex(search), $options: 'i' } }
        ]
      };
      
      // If we already have access control $or, combine them with $and
      if (filter.$or) {
        filter.$and = [
          { $or: filter.$or },
          searchFilter
        ];
        delete filter.$or;
      } else {
        Object.assign(filter, searchFilter);
      }
    }

    if (status && status !== 'all') {
      // Comma-separated values become an $in. The Records tab needs
      // completed|pending_verification|verified in ONE query: without it the page had to fetch
      // unfiltered and gate client-side, which left the paginator describing a different set
      // than the rows it showed — wrong totals, and pages that rendered empty.
      const statuses = status.split(',').map((s) => s.trim()).filter(Boolean);
      filter.status = statuses.length > 1 ? { $in: statuses } : statuses[0];
    }

    if (priority && priority !== 'all') {
      filter.priority = priority;
    }

    // Downtime filters (TYJ request, 6 Aug 2026). Both are server-side so the paginator and the rows
    // describe the same set — the Records-tab lesson above.
    //
    // ⚠️ Neither may assign `filter.$or` directly. The access-control block above already uses `$or`
    // for normal users and `$and` for search; a third writer would silently REPLACE the access scope,
    // which is the exact bug STATE.md §2 records for search-vs-scope. Everything below composes
    // through `$and` instead.
    const andClauses: any[] = [];

    if (downtimeType && downtimeType !== 'all') {
      if (downtimeType === 'not_recorded') {
        // Written as null by the POST when no downtime was calculated, and absent on legacy rows.
        andClauses.push({ $or: [{ downtimeType: null }, { downtimeType: { $exists: false } }] });
      } else if (downtimeType === 'planned' || downtimeType === 'unplanned') {
        filter.downtimeType = downtimeType;
      }
    }

    if (hasDowntime && hasDowntime !== 'all') {
      if (hasDowntime === 'yes') {
        andClauses.push({ downtime: { $gt: 0 } });
      } else if (hasDowntime === 'no') {
        andClauses.push({ $or: [{ downtime: null }, { downtime: { $exists: false } }, { downtime: 0 }] });
      }
    }

    if (andClauses.length > 0) {
      filter.$and = [...(filter.$and || []), ...andClauses];
    }

    // Apply date range filter
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) {
        filter.date.$gte = new Date(startDate);
      }
      if (endDate) {
        // Add one day to endDate to include the entire end date
        const endDateObj = new Date(endDate);
        endDateObj.setDate(endDateObj.getDate() + 1);
        filter.date.$lt = endDateObj;
      }
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Get total count for pagination
    const totalCount = await db.collection('dailylogactivities').countDocuments(filter);
    
    // Fetch activities with pagination and sorting
    const activities = await db.collection('dailylogactivities')
      .find(filter)
      .sort({ [sortBy]: sortOrder })
      .skip(skip)
      .limit(limit)
      .toArray();

    // Transform activities to include id field and ensure consistent format
    const transformedActivities = activities.map(activity => ({
      ...activity,
      id: activity._id.toString(),
    }));

    // Calculate pagination info
    const totalPages = Math.ceil(totalCount / limit);
    const hasNext = page < totalPages;
    const hasPrev = page > 1;

    return NextResponse.json({
      success: true,
      data: {
        activities: transformedActivities,
        pagination: {
          currentPage: page,
          totalPages,
          totalCount,
          hasNext,
          hasPrev,
        }
      },
      message: 'Daily log activities retrieved successfully'
    }, { status: 200 });

  }
}, { connect: false });

export const POST = withAuth(async ({ request, user }) => {
  {

    // Connect to MongoDB
    const { db } = await connectToDatabase();
    
    const body = await request.json();
    
    // Add created by information
    body.createdBy = user.id;
    body.createdByName = user.name;

    // For non-super-admin users, enforce department restrictions
    if (user.accessLevel !== 'super_admin') {
      // Lock department to user's department
      body.departmentName = user.department;
      // Find department ID from departments collection
      const department = await db.collection('departments').findOne({ name: user.department });
      if (department) {
        body.departmentId = department._id.toString();
      }
    }

    // Validate required fields
    const startTime = body.startTime || body.time; // Support both legacy and new field
    const attendedBy = Array.isArray(body.attendedBy) ? body.attendedBy : [body.attendedBy]; // Ensure array format
    
    if (!startTime || !body.area || !body.departmentId || !body.assetId || 
        !body.natureOfProblem || !body.commentsOrSolution || 
        attendedBy.length === 0 || attendedBy[0] === '') {
      return NextResponse.json(
        { success: false, message: 'Required fields are missing including start time and at least one attendee' },
        { status: 400 }
      );
    }

    // Process attendee data
    const attendedByArray = Array.isArray(body.attendedBy) ? body.attendedBy : [body.attendedBy];
    const attendedByNameArray = Array.isArray(body.attendedByName) ? body.attendedByName : [body.attendedByName];
    
    // Prepare time and downtime data
    body.startTime = startTime;
    body.time = startTime; // Keep legacy field for backward compatibility
    body.attendedBy = attendedByArray;
    body.attendedByName = attendedByNameArray;
    
    // Calculate downtime if both start and end times are provided
    let calculatedDowntime = null;
    if (body.startTime && body.endTime) {
      const { calculateDowntime } = await import('@/lib/downtime-utils');
      calculatedDowntime = calculateDowntime(body.startTime, body.endTime);
    }

    // Validate downtimeType - only allow when there's actual downtime
    let downtimeType = null;
    if (body.downtimeType && (calculatedDowntime !== null || body.downtime !== null)) {
      // Validate downtimeType values
      if (body.downtimeType === 'planned' || body.downtimeType === 'unplanned') {
        downtimeType = body.downtimeType;
      }
    }

    const now = new Date();
    const timestamp = now.toISOString();

    // Create initial activity history entry
    const initialHistoryEntry = {
      timestamp,
      action: 'created' as const,
      performedBy: user.id,
      performedByName: user.name,
      details: `Activity created by ${user.name}`,
      previousValue: null,
      newValue: body.status || 'open'
    };

    // If an employee is assigned, add assignment history
    const historyEntries: ActivityHistoryEntry[] = [initialHistoryEntry];
    if (body.assignedTo && body.assignedToName) {
      historyEntries.push({
        timestamp,
        action: 'assigned' as 'assigned',
        performedBy: user.id,
        performedByName: user.name,
        details: `Activity assigned to ${body.assignedToName}`,
        previousValue: null,
        newValue: body.assignedToName
      });
    }

    // Prepare activity document
    const activityData = {
      date: body.date ? new Date(body.date) : new Date(),
      time: body.time,
      startTime: body.startTime,
      endTime: body.endTime || null,
      downtime: calculatedDowntime,
      downtimeType: downtimeType,
      area: body.area,
      departmentId: body.departmentId,
      departmentName: body.departmentName,
      assetId: body.assetId,
      assetName: body.assetName,
      natureOfProblem: body.natureOfProblem,
      commentsOrSolution: body.commentsOrSolution,
      // Assignment fields
      assignedTo: body.assignedTo || body.attendedBy, // Default to attendedBy if no specific assignment
      assignedToName: body.assignedToName || body.attendedByName,
      attendedBy: body.attendedBy,
      attendedByName: body.attendedByName,
      // Verification fields
      adminVerified: false,
      adminVerifiedBy: null,
      adminVerifiedByName: null,
      adminVerifiedAt: null,
      adminNotes: null,
      verifiedBy: body.verifiedBy || null, // Legacy field
      verifiedByName: body.verifiedByName || null, // Legacy field
      status: body.status || 'open',
      priority: body.priority || 'medium',
      createdBy: body.createdBy,
      createdByName: body.createdByName,
      createdAt: now,
      updatedAt: now,
      // Image data
      images: body.images || [],
      // Activity history
      activityHistory: historyEntries,
    };

    // Insert into MongoDB
    const result = await db.collection('dailylogactivities').insertOne(activityData);

    // Fetch the created activity to return with proper formatting
    const createdActivity = await db.collection('dailylogactivities').findOne({ _id: result.insertedId });

    // Create asset activity log entry
    if (createdActivity) {
      try {
        const protocol = request.headers.get('x-forwarded-proto') || 'http';
        const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || 'localhost:3000';
        const baseUrl = `${protocol}://${host}`;
        
        const activityLogResponse = await fetch(`${baseUrl}/api/activity-logs`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': request.headers.get('Authorization') || '',
            'Cookie': request.headers.get('Cookie') || '',
          },
          body: JSON.stringify({
            assetId: body.assetId,
            assetName: body.assetName,
            assetTag: body.assetTag,
            module: 'daily_log_activity',
            action: 'created',
            title: 'Daily Activity Created',
            description: `Daily activity created: ${body.natureOfProblem}`,
            problem: body.natureOfProblem,
            solution: body.commentsOrSolution,
            assignedTo: body.assignedTo || body.attendedBy,
            assignedToName: body.assignedToName || body.attendedByName,
            priority: (body.priority || 'medium').toLowerCase() as any,
            status: 'pending',
            recordId: createdActivity._id.toString(),
            recordType: 'daily_activity',
            metadata: {
              area: body.area,
              time: body.time,
              startTime: body.startTime,
              endTime: body.endTime,
              downtime: calculatedDowntime,
              downtimeType: downtimeType,
              natureOfProblem: body.natureOfProblem,
              commentsOrSolution: body.commentsOrSolution,
              notes: body.commentsOrSolution,
              attendedBy: body.attendedByName
            }
          })
        });
        
        if (activityLogResponse.ok) {
          console.log('✅ [Daily Activity] - Activity log created');
        } else {
          console.error('❌ [Daily Activity] - Activity log creation failed:', await activityLogResponse.text());
        }

        // Create unified activity log entry
        await createLogEntryServer({
          module: 'daily-log-activities',
          entityId: createdActivity._id.toString(),
          entityName: `Daily Activity - ${body.assetName}`,
          action: 'create',
          actionDescription: getActionDescription('create', `Daily Activity - ${body.assetName}`, 'daily-log-activities'),
          fieldsChanged: [],
          metadata: {
            assetId: body.assetId,
            assetName: body.assetName,
            area: body.area,
            departmentName: body.departmentName,
            natureOfProblem: body.natureOfProblem,
            commentsOrSolution: body.commentsOrSolution,
            status: body.status || 'open',
            priority: body.priority || 'medium',
            attendedByName: body.attendedByName,
            assignedToName: body.assignedToName,
            downtime: calculatedDowntime,
            downtimeType: downtimeType
          }
        }, user, {
          ipAddress: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
          userAgent: request.headers.get('user-agent') || ''
        });
      } catch (error) {
        console.error('Failed to create activity logs:', error);
        // Don't fail the main operation if activity log creation fails
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Daily log activity created successfully',
      data: {
        ...createdActivity,
        id: createdActivity?._id.toString(),
      }
    }, { status: 201 });

  }
});