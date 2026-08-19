import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { createLogEntryServer, getActionDescription } from '@/lib/log-tracking';
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';

// Base URL for the backend server

export const GET = withAuth(async ({ request, user, scopeParams }) => {
  {

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'schedules'; // schedules or records
    const status = searchParams.get('status');
    const priority = searchParams.get('priority');
    const frequency = searchParams.get('frequency');

    // Build query parameters
    const queryParams = new URLSearchParams();
    if (status) queryParams.append('status', status);
    if (priority) queryParams.append('priority', priority);
    if (frequency) queryParams.append('frequency', frequency);

    // Issue 4 Fix: Forward date range and limit so time-filtered reports work correctly
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const limit = searchParams.get('limit');
    if (startDate) queryParams.append('startDate', startDate);
    if (endDate) queryParams.append('endDate', endDate);
    if (limit) queryParams.append('limit', limit);
    
    // Department scope, keyed on accessLevel — NOT on `role`. The login route maps BOTH
    // super_admin and department_admin to the backend role 'admin'
    // (app/api/auth/login/route.ts:98), so `user.role !== 'admin'` is false for every department
    // admin and left them entirely unscoped. Express's enforceDepartmentAccess now overrides this
    // param anyway, but the tier must not depend on that to be correct.
    scopeParams(queryParams);


    // Backend path uses /api/maintenance/{schedules|records}
    const endpoint = type === 'records' ? 'maintenance/records' : 'maintenance/schedules';
    const url = `${SERVER_BASE_URL}/api/${endpoint}${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;

    // Forward request to backend server
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        ...authHeader(request),
        'Content-Type': 'application/json',
        'X-User-Department': user?.department || 'General',
        'X-User-Name': user?.name || 'Test User',
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      return NextResponse.json(
        { success: false, message: errorData.message || `Failed to fetch maintenance ${type}` },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, { status: 200 });

  }
});

export const POST = withAuth(async ({ request, user, scopeParams }) => {
  {

    const body = await request.json();
    const { type, ...data } = body;

    // Add department to data. Only a super_admin may write into a department other than their own:
    // `user.role !== 'admin'` was false for every department_admin (login maps them to role 'admin'),
    // so a department admin could create maintenance work in ANY department by naming it in the body.
    if (!data.department || user.accessLevel !== 'super_admin') {
      data.department = user.department;
    }

    // Add createdBy information
    data.createdBy = user.name;
    data.createdById = user.id;

    // Validate required fields based on type
    if (type === 'schedule') {
      if (!data.assetId || !data.title || !data.frequency) {
        return NextResponse.json(
          { success: false, message: 'Asset ID, title, and frequency are required for schedules' },
          { status: 400 }
        );
      }
    } else if (type === 'record') {
      if (!data.scheduleId || !data.assetId || !data.technician) {
        return NextResponse.json(
          { success: false, message: 'Schedule ID, asset ID, and technician are required for records' },
          { status: 400 }
        );
      }
    } else {
      return NextResponse.json(
        { success: false, message: 'Type must be either "schedule" or "record"' },
        { status: 400 }
      );
    }

    const endpoint = type === 'record' ? 'maintenance/records' : 'maintenance/schedules';

    // Forward request to backend server
    const response = await fetch(`${SERVER_BASE_URL}/api/${endpoint}`, {
      method: 'POST',
      headers: {
        ...authHeader(request),
        'Content-Type': 'application/json',
        'X-User-Department': user?.department || 'General',
        'X-User-Name': user?.name || 'Test User',
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const errorData = await response.json();
      return NextResponse.json(
        { success: false, message: errorData.message || `Failed to create maintenance ${type}` },
        { status: response.status }
      );
    }

    const result = await response.json();

    // Create log entry for maintenance creation
    try {
      console.log('🚀 [Maintenance] - Creating log entry for:', type);
      console.log('User context:', { 
        hasUser: !!user, 
        userId: user?.id, 
        userName: user?.name,
        userDepartment: user?.department
      });
      console.log('Result data:', { 
        resultId: result.data?.id || result.id,
        entityData: data 
      });

      const clientIP = request.headers.get('x-forwarded-for') || 
                      request.headers.get('x-real-ip') || 
                      'unknown';
      const userAgent = request.headers.get('user-agent') || 'unknown';

      const entityName = type === 'schedule' 
        ? `${data.title} (${data.assetName || data.assetId})` 
        : `${data.technician} - ${data.assetName || data.assetId}`;

      // Only create log if we have valid user context
      if (!user?.id) {
        console.warn('⚠️ [Maintenance] - Skipping log creation: No user context available');
        return NextResponse.json(result, { status: 201 });
      }

      const logResult = await createLogEntryServer(
        {
          module: 'maintenance',
          entityId: result.data?.id || result.id || 'unknown',
          entityName,
          action: 'create',
          actionDescription: getActionDescription('create', entityName, 'maintenance'),
          metadata: {
            type: type,
            assetId: data.assetId,
            assetName: data.assetName,
            department: data.department,
            ...(type === 'schedule' && {
              frequency: data.frequency,
              priority: data.priority,
              assignedTechnician: data.assignedTechnician
            }),
            ...(type === 'record' && {
              technician: data.technician,
              status: data.status,
              completedDate: data.completedDate
            })
          }
        },
        {
          id: user.id,
          name: user.name,
          email: user.email,
          department: user.department,
          accessLevel: user.accessLevel
        },
        {
          ipAddress: clientIP,
          userAgent: userAgent
        }
      );

      if (logResult.success) {
        console.log('✅ [Maintenance] - Log entry created successfully');
      } else {
        console.error('❌ [Maintenance] - Log entry creation failed:', logResult.error);
      }
    } catch (logError) {
      console.error('💥 [Maintenance] - Exception during log creation:', logError);
      // Don't fail the main operation if logging fails
    }

    return NextResponse.json(result, { status: 201 });

  }
}); 