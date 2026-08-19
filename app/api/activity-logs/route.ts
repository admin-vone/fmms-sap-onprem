import { NextRequest, NextResponse } from 'next/server'
import { withAuth } from '@/lib/http/with-auth';
import { capPageSize } from '@/lib/pagination';
import { getUserContext } from '@/lib/auth-helpers'
import { connectToDatabase } from '@/lib/mongodb'
import { ObjectId } from 'mongodb'
import type { ActivityLogEntry, CreateActivityLogRequest, ActivityLogFilters } from '@/types/activity-log'

export const GET = withAuth(async ({ request, user, scope}) => {
  {

    const { searchParams } = new URL(request.url)
    
    // Parse filters
    const filters: ActivityLogFilters = {
      assetId: searchParams.get('assetId') || undefined,
      module: searchParams.get('module') as any || undefined,
      action: searchParams.get('action') as any || undefined,
      priority: searchParams.get('priority') as any || undefined,
      status: searchParams.get('status') as any || undefined,
      assignedTo: searchParams.get('assignedTo') || undefined,
      department: searchParams.get('department') || undefined,
      dateFrom: searchParams.get('dateFrom') || undefined,
      dateTo: searchParams.get('dateTo') || undefined,
      search: searchParams.get('search') || undefined,
      showDeleted: searchParams.get('showDeleted') === 'true'
    }

    // Pagination
    const page = parseInt(searchParams.get('page') || '1')
    const limit = capPageSize(searchParams.get('limit'), 50)
    const skip = (page - 1) * limit


    const { db } = await connectToDatabase()
    
    // Build query
    const query: any = {}
    
    // Asset filter
    if (filters.assetId) {
      query.assetId = filters.assetId
    }
    
    // Module filter
    if (filters.module) {
      if (filters.module === 'tickets') {
        query.module = { $in: ['tickets', 'ticket'] }
      } else {
        query.module = filters.module
      }
    }
    
    // Action filter
    if (filters.action) {
      query.action = filters.action
    }
    
    // Priority filter
    if (filters.priority) {
      query.priority = filters.priority
    }
    
    // Status filter
    if (filters.status) {
      query.status = filters.status
    }
    
    // Assigned to filter
    if (filters.assignedTo) {
      query.assignedTo = filters.assignedTo
    }
    
    // Department filter - for non-super-admin users
    Object.assign(query, scope({}));
    if (user.accessLevel === 'super_admin' && filters.department) query.department = filters.department;
    
    // Date range filter
    if (filters.dateFrom || filters.dateTo) {
      query.createdAt = {}
      if (filters.dateFrom) {
        query.createdAt.$gte = filters.dateFrom
      }
      if (filters.dateTo) {
        query.createdAt.$lte = filters.dateTo
      }
    }
    
    // Search filter
    if (filters.search) {
      query.$or = [
        { title: { $regex: filters.search, $options: 'i' } },
        { description: { $regex: filters.search, $options: 'i' } },
        { assetName: { $regex: filters.search, $options: 'i' } },
        { createdByName: { $regex: filters.search, $options: 'i' } }
      ]
    }
    
    // Soft delete filter
    if (!filters.showDeleted) {
      query.isDeleted = { $ne: true }
    }

    // Get logs from activitylogs collection
    const logs = await db.collection('activitylogs')
      .find(query)
      .sort({ createdAt: -1 })
      .toArray()

    // Get daily log activities for the same asset to include downtime data
    let dailyLogActivities: any[] = []
    
    // Determine if we should fetch daily logs based on filters
    let shouldFetchDailyLogs = !!filters.assetId
    
    if (filters.module && filters.module !== 'daily_log_activity') {
      shouldFetchDailyLogs = false
    }
    
    if (filters.action && filters.action !== 'downtime_logged') {
      shouldFetchDailyLogs = false
    }

    if (shouldFetchDailyLogs) {
      const dailyQuery: any = { 
        assetId: filters.assetId,
        $and: [
          { downtime: { $exists: true, $ne: null } },
          { downtimeType: { $exists: true, $ne: null } }
        ]
      }
      
      // Apply priority filter
      if (filters.priority) {
        dailyQuery.priority = filters.priority
      }
      
      // Apply status filter mapping
      if (filters.status) {
        if (filters.status === 'completed') {
           dailyQuery.status = { $in: ['completed', 'verified'] }
        } else if (filters.status === 'in_progress') {
           dailyQuery.status = { $nin: ['completed', 'verified'] }
        } else {
           // No other statuses apply to daily logs
           shouldFetchDailyLogs = false 
        }
      }
      
      // Apply search filter
      if (filters.search && shouldFetchDailyLogs) {
         dailyQuery.$or = [
            { natureOfProblem: { $regex: filters.search, $options: 'i' } },
            { commentsOrSolution: { $regex: filters.search, $options: 'i' } },
            { assetName: { $regex: filters.search, $options: 'i' } },
            { createdByName: { $regex: filters.search, $options: 'i' } }
         ]
      }
      
      // Apply department filter for daily activities too
      Object.assign(dailyQuery, scope({}, 'departmentName'));
      if (user.accessLevel === 'super_admin' && filters.department) {
        dailyQuery.departmentName = filters.department
      }
      
      // Apply date filter to daily activities
      if (filters.dateFrom || filters.dateTo) {
        dailyQuery.createdAt = {}
        if (filters.dateFrom) {
          dailyQuery.createdAt.$gte = filters.dateFrom
        }
        if (filters.dateTo) {
          dailyQuery.createdAt.$lte = filters.dateTo
        }
      }

      if (shouldFetchDailyLogs) {
        dailyLogActivities = await db.collection('dailylogactivities')
          .find(dailyQuery)
          .sort({ createdAt: -1 })
          .toArray()
      }
    }

    // Convert daily log activities to activity log format
    const dailyLogActivityLogs = dailyLogActivities.map(activity => ({
      _id: new ObjectId(),
      assetId: activity.assetId,
      assetName: activity.assetName,
      module: 'daily_log_activity',
      action: 'downtime_logged',
      title: `Downtime Event: ${activity.natureOfProblem.substring(0, 50)}${activity.natureOfProblem.length > 50 ? '...' : ''}`,
      description: activity.commentsOrSolution,
      createdBy: activity.createdBy,
      createdByName: activity.createdByName,
      department: activity.departmentName,
      assignedTo: activity.assignedTo,
      assignedToName: activity.assignedToName,
      priority: activity.priority,
      status: activity.status === 'completed' || activity.status === 'verified' ? 'completed' : 'in_progress',
      recordId: activity._id.toString(),
      recordType: 'daily_log_activity',
      metadata: {
        downtime: activity.downtime,
        downtimeType: activity.downtimeType,
        duration: activity.downtime,
        notes: `Activity from ${activity.startTime}${activity.endTime ? ` to ${activity.endTime}` : ''} - ${activity.downtimeType} downtime`,
        area: activity.area
      },
      createdAt: activity.createdAt,
      updatedAt: activity.updatedAt,
      completedAt: activity.status === 'completed' || activity.status === 'verified' ? activity.updatedAt : undefined
    }))

    // Combine and sort all logs
    const allLogs = [...logs, ...dailyLogActivityLogs].sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )

    // Apply pagination to combined results
    const total = allLogs.length
    const paginatedLogs = allLogs.slice(skip, skip + limit)

    // Transform logs
    const transformedLogs = paginatedLogs.map(log => ({
      ...log,
      id: log._id.toString(),
      _id: undefined
    }))

    // Calculate summary from all combined logs
    const summary = {
      totalActivities: total,
      byModule: allLogs.reduce((acc: any, log: any) => {
        acc[log.module] = (acc[log.module] || 0) + 1
        return acc
      }, {}),
      byStatus: allLogs.reduce((acc: any, log: any) => {
        acc[log.status] = (acc[log.status] || 0) + 1
        return acc
      }, {}),
      byPriority: allLogs.reduce((acc: any, log: any) => {
        acc[log.priority] = (acc[log.priority] || 0) + 1
        return acc
      }, {})
    }

    console.log('🚀 [Activity Log API] - Found', transformedLogs.length, 'logs')

    return NextResponse.json({
      success: true,
      data: {
        logs: transformedLogs,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNext: page * limit < total,
          hasPrev: page > 1
        },
        summary
      },
      message: 'Activity logs retrieved successfully'
    })

  }
});

export const POST = withAuth(async ({ request, user, scope}) => {
  {

    const body: CreateActivityLogRequest = await request.json()
    

    // Validation
    if (!body.assetId || !body.module || !body.action || !body.title || !body.recordId) {
      return NextResponse.json(
        { success: false, message: 'Missing required fields' },
        { status: 400 }
      )
    }

    const { db } = await connectToDatabase()
    
    // Create activity log entry
    const activityLog = {
      assetId: body.assetId,
      assetName: body.assetName,
      assetTag: body.assetTag,
      module: body.module,
      action: body.action,
      title: body.title,
      description: body.description,
      problem: body.problem,
      solution: body.solution,
      createdBy: user.id,
      createdByName: user.name,
      department: user.department,
      assignedTo: body.assignedTo,
      assignedToName: body.assignedToName,
      priority: body.priority,
      status: body.status,
      recordId: body.recordId,
      recordType: body.recordType,
      metadata: body.metadata,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isDeleted: false
    }

    // Insert activity log
    const result = await db.collection('activitylogs').insertOne(activityLog)
    
    if (!result.insertedId) {
      return NextResponse.json(
        { success: false, message: 'Failed to create activity log' },
        { status: 500 }
      )
    }

    // Get created log
    const createdLog = await db.collection('activitylogs').findOne({ _id: result.insertedId })
    


    return NextResponse.json({
      success: true,
      data: {
        ...createdLog,
        id: createdLog?._id.toString(),
        _id: undefined
      },
      message: 'Activity log created successfully'
    }, { status: 201 })

  }
});
