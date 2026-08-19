import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { PerformanceModel } from '@/models/Performance';
import { getUserContext } from '@/lib/auth-helpers';
import type { PerformanceInput } from '@/types/performance';
import { withAuth } from '@/lib/http/with-auth';

// GET - Fetch performance records
export const GET = withAuth(async ({ request, user, scope }) => {
  {
    const { searchParams } = new URL(request.url);
    
    // Extract query parameters
    const employeeId = searchParams.get('employeeId');
    const department = searchParams.get('department');
    const role = searchParams.get('role');
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '10');
    const sortBy = searchParams.get('sortBy') || 'updatedAt';
    const sortOrder = searchParams.get('sortOrder') === 'asc' ? 1 : -1;
    
    // Build query filter.
    // `scope()` pins the department for everyone except super_admin. The old code read
    // `if (department) filter.department = department` FIRST and only fell back to the user's
    // own department in the `else`, so any caller could read another department's performance
    // records — which carry employee work history — just by passing `?department=`.
    const filter: any = scope({});

    if (employeeId) {
      filter.employeeId = employeeId;
    }

    // Only a super_admin may narrow to a department other than their own.
    if (user.accessLevel === 'super_admin' && department) {
      filter.department = department;
    }

    if (role) {
      filter.role = role;
    }
    
    // Calculate pagination
    const skip = (page - 1) * limit;
    
    // Execute query with pagination
    const [performances, totalCount] = await Promise.all([
      PerformanceModel.find(filter)
        .sort({ [sortBy]: sortOrder })
        .skip(skip)
        .limit(limit)
        .lean(),
      PerformanceModel.countDocuments(filter)
    ]);
    
    // Calculate pagination info
    const totalPages = Math.ceil(totalCount / limit);
    const hasNext = page < totalPages;
    const hasPrevious = page > 1;
    
    return NextResponse.json({
      success: true,
      data: {
        performances,
        pagination: {
          currentPage: page,
          totalPages,
          totalCount,
          hasNext,
          hasPrevious
        }
      },
      message: 'Performance records retrieved successfully'
    }, { status: 200 });
  }
});

// POST - Create or update performance record
export const POST = withAuth(async ({ request, user }) => {
  {
    console.log('🎯 PERFORMANCE API - POST request received');
    console.log('🎯 Request URL:', request.url);
    console.log('🎯 Request method:', request.method);
    console.log('🎯 Request headers:', Object.fromEntries(request.headers.entries()));
    
    console.log('🎯 PERFORMANCE API - Database connected successfully');
    

    const body: PerformanceInput = await request.json();
    console.log('🎯 PERFORMANCE API - Request body received:', JSON.stringify(body, null, 2));
    
    // This is create-OR-OVERWRITE (`findOneAndUpdate` by employeeId below), so an ungated POST let
    // any authenticated user replace any employee's performance record — including wiping the whole
    // `workHistory` array — in any department. Presence-of-three-fields was the only check.
    //
    // The legitimate callers are all admins already: the maintenance and safety-inspection
    // record/schedule routes self-fetch this endpoint forwarding the caller's own bearer, and those
    // routes proxy to Express behind `requireAccessLevel(['super_admin','department_admin'])`.
    // The one browser caller — `app/employees/[id]/page.tsx:196`, which initialises a record on a
    // page view — already swallows failure in a `catch` that only warns, so a normal user viewing an
    // employee simply stops triggering a write, which is the correct behaviour for a page view.
    if (user.accessLevel !== 'super_admin' && user.accessLevel !== 'department_admin') {
      return NextResponse.json({
        success: false,
        message: 'You do not have permission to create performance records'
      }, { status: 403 });
    }

    // Validate required fields
    if (!body.employeeId || !body.employeeName || !body.department) {
      return NextResponse.json({
        success: false,
        message: 'Employee ID, name, and department are required'
      }, { status: 400 });
    }
    
    // Check if performance record already exists for this employee
    let performanceRecord = await PerformanceModel.findOne({ 
      employeeId: body.employeeId 
    });
    
    if (performanceRecord) {
      // Update existing record
      const updatedRecord = await PerformanceModel.findOneAndUpdate(
        { employeeId: body.employeeId },
        {
          $set: {
            employeeName: body.employeeName,
            employeeEmail: body.employeeEmail,
            department: body.department,
            role: body.role,
            ...(body.workHistory && { workHistory: body.workHistory }),
            ...(body.assetAssignments && { assetAssignments: body.assetAssignments }),
            ...(body.currentAssignments && { currentAssignments: body.currentAssignments }),
            ...(body.performanceMetrics && { 
              performanceMetrics: {
                ...performanceRecord.performanceMetrics,
                ...body.performanceMetrics
              }
            }),
            ...(body.totalWorkHours !== undefined && { totalWorkHours: body.totalWorkHours }),
            ...(body.productivityScore !== undefined && { productivityScore: body.productivityScore }),
            ...(body.reliabilityScore !== undefined && { reliabilityScore: body.reliabilityScore }),
            updatedAt: new Date()
          }
        },
        { new: true, lean: true }
      );
      
      return NextResponse.json({
        success: true,
        data: updatedRecord,
        message: 'Performance record updated successfully'
      }, { status: 200 });
      
    } else {
      // Create new performance record
      const newPerformanceData = {
        employeeId: body.employeeId,
        employeeName: body.employeeName,
        employeeEmail: body.employeeEmail || '',
        department: body.department,
        role: body.role || '',
        workHistory: body.workHistory || [],
        assetAssignments: body.assetAssignments || [],
        currentAssignments: body.currentAssignments || [],
        performanceMetrics: {
          totalTasksCompleted: 0,
          averageCompletionTime: 0,
          ticketsResolved: 0,
          maintenanceCompleted: 0,
          safetyInspectionsCompleted: 0,
          dailyLogEntries: 0,
          efficiency: 0,
          rating: 0,
          ...body.performanceMetrics
        },
        totalWorkHours: body.totalWorkHours || 0,
        productivityScore: body.productivityScore || 0,
        reliabilityScore: body.reliabilityScore || 0
      };
      
      const createdRecord = await PerformanceModel.create(newPerformanceData);
      
      return NextResponse.json({
        success: true,
        data: createdRecord,
        message: 'Performance record created successfully'
      }, { status: 201 });
    }
    
  }
});
