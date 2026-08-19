import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { capPageSize } from '@/lib/pagination';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB from '@/lib/mongodb';
import LogTracking from '@/models/LogTracking';

export const GET = withAuth(async ({ request, user }) => {
  {


    const { searchParams } = new URL(request.url);
    
    // Parse query parameters
    const module = searchParams.get('module');
    const entityId = searchParams.get('entityId');
    const action = searchParams.get('action');
    const userId = searchParams.get('userId');
    const limit = capPageSize(searchParams.get('limit'), 50);
    const page = parseInt(searchParams.get('page') || '1');
    const sortBy = searchParams.get('sortBy') || 'createdAt';
    const sortOrder = searchParams.get('sortOrder') || 'desc';
    // Super-admin-only filters. Read here, applied below ONLY inside the super_admin branch — a
    // non-super passing ?department= must never widen their own scope (the trap that let a Production
    // user read Maintenance rows elsewhere; see STATE.md, 12 Jul).
    const department = searchParams.get('department');
    const userAccessLevel = searchParams.get('userAccessLevel');
    const dateFrom = searchParams.get('dateFrom');
    const dateTo = searchParams.get('dateTo');

    // Build filter query
    const filterQuery: any = {};

    // Module filter (required)
    if (module) {
      filterQuery.module = module;
    }

    // Entity filter
    if (entityId) {
      filterQuery.entityId = entityId;
    }

    // Action filter
    if (action) {
      filterQuery.action = action;
    }

    // User filter
    if (userId) {
      filterQuery.userId = userId;
    }

    // ── The read hierarchy ────────────────────────────────────────────────────────────────────
    // normal_user and department_admin: pinned to their OWN department, and an explicit
    //   ?department= cannot widen it. Both tiers see their department's activity, their own included.
    // super_admin: everything, narrowable by department / access level / person / module / action /
    //   date. The extra filters live in this branch on purpose — reading them outside it is how a
    //   scope widening gets reintroduced.
    if (user.accessLevel === 'super_admin') {
      if (department && department !== 'all') filterQuery.userDepartment = department;
      if (userAccessLevel && userAccessLevel !== 'all') filterQuery.userAccessLevel = userAccessLevel;
    } else {
      filterQuery.userDepartment = user.department;
    }

    // Date range — safe for every role: it narrows, never widens.
    if (dateFrom || dateTo) {
      filterQuery.createdAt = {};
      if (dateFrom) filterQuery.createdAt.$gte = new Date(dateFrom);
      if (dateTo) filterQuery.createdAt.$lte = new Date(dateTo);
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Build sort object
    const sortObj: any = {};
    sortObj[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Execute query with pagination
    const [logs, totalCount] = await Promise.all([
      LogTracking.find(filterQuery)
        .sort(sortObj)
        .skip(skip)
        .limit(limit)
        .lean(),
      LogTracking.countDocuments(filterQuery)
    ]);

    // Calculate pagination metadata
    const totalPages = Math.ceil(totalCount / limit);
    const hasNext = page < totalPages;
    const hasPrevious = page > 1;

    return NextResponse.json({
      success: true,
      data: {
        logs: logs.map(log => ({
          id: (log._id as any).toString(),
          module: log.module,
          entityId: log.entityId,
          entityName: log.entityName,
          action: log.action,
          actionDescription: log.actionDescription,
          userId: log.userId,
          userName: log.userName,
          userEmail: log.userEmail,
          userDepartment: log.userDepartment,
          userAccessLevel: log.userAccessLevel,
          fieldsChanged: log.fieldsChanged || [],
          metadata: log.metadata || {},
          createdAt: log.createdAt,
          updatedAt: log.updatedAt
        })),
        pagination: {
          currentPage: page,
          totalPages,
          totalCount,
          limit,
          hasNext,
          hasPrevious
        }
      },
      message: 'Log entries retrieved successfully'
    });

  }
});

export const POST = withAuth(async ({ request, user }) => {
  {


    const body = await request.json();

    // Validate required fields
    const requiredFields = ['module', 'entityId', 'entityName', 'action', 'actionDescription'];
    const missingFields = requiredFields.filter(field => !body[field]);
    
    if (missingFields.length > 0) {
      return NextResponse.json(
        { success: false, message: `Missing required fields: ${missingFields.join(', ')}` },
        { status: 400 }
      );
    }

    // Validate enum values
    const validModules = ['parts', 'assets', 'tickets', 'employees', 'locations', 'departments', 'maintenance', 'safety-inspection', 'daily-log-activities', 'meeting-minutes', 'stock-transactions'];
    const validActions = ['create', 'update', 'delete', 'status_change', 'assign', 'unassign', 'approve', 'reject', 'complete', 'cancel'];

    if (!validModules.includes(body.module)) {
      return NextResponse.json(
        { success: false, message: `Invalid module. Must be one of: ${validModules.join(', ')}` },
        { status: 400 }
      );
    }

    if (!validActions.includes(body.action)) {
      return NextResponse.json(
        { success: false, message: `Invalid action. Must be one of: ${validActions.join(', ')}` },
        { status: 400 }
      );
    }

    // Get client IP and user agent for metadata
    const clientIP = request.headers.get('x-forwarded-for') || 
                    request.headers.get('x-real-ip') || 
                    'unknown';
    const userAgent = request.headers.get('user-agent') || 'unknown';

    // Prepare log entry data
    const logData = {
      module: body.module,
      entityId: body.entityId,
      entityName: body.entityName,
      action: body.action,
      actionDescription: body.actionDescription,
      
      // User information from authenticated user
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      userDepartment: user.department,
      userAccessLevel: user.accessLevel,
      
      // Change details
      fieldsChanged: body.fieldsChanged || [],
      
      // Metadata
      metadata: {
        ipAddress: clientIP,
        userAgent: userAgent,
        sessionId: body.sessionId,
        reason: body.reason,
        relatedEntities: body.relatedEntities || [],
        ...body.metadata // Allow additional metadata
      }
    };

    // Create log entry
    const logEntry = new LogTracking(logData);
    const savedLog = await logEntry.save();

    return NextResponse.json({
      success: true,
      data: {
        id: savedLog._id.toString(),
        module: savedLog.module,
        entityId: savedLog.entityId,
        entityName: savedLog.entityName,
        action: savedLog.action,
        actionDescription: savedLog.actionDescription,
        userId: savedLog.userId,
        userName: savedLog.userName,
        userEmail: savedLog.userEmail,
        userDepartment: savedLog.userDepartment,
        userAccessLevel: savedLog.userAccessLevel,
        fieldsChanged: savedLog.fieldsChanged,
        metadata: savedLog.metadata,
        createdAt: savedLog.createdAt,
        updatedAt: savedLog.updatedAt
      },
      message: 'Log entry created successfully'
    });

  }
});
