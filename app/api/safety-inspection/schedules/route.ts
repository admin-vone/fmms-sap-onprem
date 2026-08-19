import { NextRequest, NextResponse } from 'next/server'
import { getUserContext } from '@/lib/auth-helpers'
import { createLogEntryServer, getActionDescription } from '@/lib/log-tracking'

import type { SafetyInspectionSchedule } from '@/types/safety-inspection'
import { activityLogApi } from '@/lib/activity-log-api'
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';
import { getSelfOrigin } from '@/lib/http/self-origin';
import { withAuth } from '@/lib/http/with-auth';



// Base URL for the backend server



// Helper function to store safety inspection performance data
async function storeSafetyInspectionPerformanceData(scheduleData: any, createdSchedule: any, user: any, request: NextRequest) {
  try {
    // Get employee details by name (since we store inspector name, not ID)
    if (!scheduleData.assignedInspector) {
      return; // No inspector assigned
    }

    const baseUrl = getSelfOrigin(request);
    const employeeResponse = await fetch(`${baseUrl}/api/employees?search=${encodeURIComponent(scheduleData.assignedInspector)}&limit=1`, {
      method: 'GET',
      headers: {
        // Self-call to a withAuth route: forward the caller's Bearer or it 401s and the perf write is skipped.
        ...authHeader(request),
        'Content-Type': 'application/json',
      },
    });

    if (!employeeResponse.ok) {
      console.warn('Could not fetch employee details for safety inspection performance tracking');
      return;
    }

    const employeeData = await employeeResponse.json();
    const employee = employeeData?.data?.employees?.[0];

    if (!employee) {
      console.warn(`Employee not found for inspector: ${scheduleData.assignedInspector}`);
      return;
    }

    // Create work history entry for the safety inspection assignment
    const workHistoryEntry = {
      type: 'safety-inspection' as const,
      title: scheduleData.title,
      description: scheduleData.description || `Safety inspection scheduled for ${scheduleData.assetName}`,
      assetName: scheduleData.assetName,
      status: 'pending' as const,
      date: scheduleData.startDate || new Date().toISOString(),
      scheduleId: createdSchedule.id,
      assignmentRole: 'Assigned Inspector'
    };

    // Create asset assignment entry
    const assetAssignment = {
      assetName: scheduleData.assetName,
      assetId: scheduleData.assetId,
      assignedDate: scheduleData.startDate || new Date().toISOString(),
      status: 'active' as const,
      role: 'primary' as const,
      notes: `Safety inspection assignment: ${scheduleData.title}`
    };

    // Store performance data
    const performanceResponse = await fetch(`${baseUrl}/api/performance`, {
      method: 'POST',
      headers: {
        ...authHeader(request),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        employeeId: employee.id,
        employeeName: employee.name,
        employeeEmail: employee.email,
        department: employee.department,
        role: employee.role,
        workHistory: [workHistoryEntry],
        assetAssignments: [assetAssignment],
        currentAssignments: [scheduleData.assetId]
      }),
    });

    if (!performanceResponse.ok) {
      const errorData = await performanceResponse.json().catch(() => ({}));
      console.warn('Failed to store safety inspection performance data:', errorData);
    } else {
      console.log('Safety inspection performance data stored successfully');
    }

  } catch (error) {
    console.error('Error in storeSafetyInspectionPerformanceData:', error);
  }
}

// Helper function to calculate next due date
function calculateNextDueDate(startDate: string, frequency: string, customFrequencyDays?: number): string {
  const start = new Date(startDate)
  const now = new Date()

  let intervalDays: number
  switch (frequency) {
    case 'daily':
      intervalDays = 1
      break
    case 'weekly':
      intervalDays = 7
      break
    case 'monthly':
      intervalDays = 30
      break
    case 'quarterly':
      intervalDays = 90
      break
    case 'half-yearly':
      intervalDays = 182
      break
    case 'annually':
      intervalDays = 365
      break
    case 'custom':
      intervalDays = customFrequencyDays || 30
      break
    default:
      intervalDays = 30
  }

  // Calculate the next due date from today
  const nextDue = new Date(now)
  nextDue.setDate(nextDue.getDate() + intervalDays)

  return nextDue.toISOString().split('T')[0]
}

// Helper function to determine if schedule is overdue
function updateScheduleStatus(schedule: SafetyInspectionSchedule): SafetyInspectionSchedule {
  const today = new Date()
  const dueDate = new Date(schedule.nextDueDate)

  if (schedule.status === 'inactive' || schedule.status === 'completed') {
    return schedule
  }

  if (dueDate < today) {
    return { ...schedule, status: 'overdue' as const }
  }

  return { ...schedule, status: 'active' as const }
}

export const GET = withAuth(async ({ request, user, scopeParams }) => {
  {
    const { searchParams } = new URL(request.url)

    // FORCES the department for non-super-admins (it used to only DEFAULT it). Note the Express
    // controller ALSO had to learn to honour `department` — it never read the param, so safety
    // schedules were unscoped at the database level regardless of what this tier sent.
    const queryString = scopeParams(searchParams).toString()
    const url = `${SERVER_BASE_URL}/api/safety-inspection/schedules${queryString ? `?${queryString}` : ''}`

    try {
      // Forward request to backend server
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          ...authHeader(request),
          'Content-Type': 'application/json',
          'X-User-Department': user?.department || 'General',
          'X-User-Name': user?.name || 'Test User',
        },
        // Add timeout to prevent hanging
        signal: AbortSignal.timeout(5000)
      })

      if (!response.ok) {
        throw new Error(`Backend response: ${response.status}`)
      }

      const data = await response.json()
      console.log('Backend data received:', data)

      // Don't populate with sample data if backend is working - just return what we got
      // Sample data population can cause confusion with mixed IDs

      return NextResponse.json(data, { status: 200 })
    } catch (backendError) {
      console.error('Backend server unavailable:', backendError)

      // Return error instead of sample data to avoid ID confusion
      return NextResponse.json({
        success: false,
        message: 'Backend server unavailable. Please check your connection and try again.',
        error: 'BACKEND_UNAVAILABLE'
      }, { status: 503 })
    }
  }
}, { connect: false })

export const POST = withAuth(async ({ request, user }) => {
  {

    const body = await request.json()

    // Handle department assignment based on user access level
    if (!body.department || body.department === '') {
      // If no department provided, use user's department
      body.department = user?.department || 'General'
      console.log('Department not provided, using user department:', body.department)
    } else if (user && user.accessLevel !== 'super_admin') {
      // Non-super admins can only create schedules for their own department
      const originalDepartment = body.department
      body.department = user.department
      console.log(`Department changed from "${originalDepartment}" to user department "${body.department}" for non-super admin`)
    }

    // Ensure department is always set
    if (!body.department || body.department === '') {
      body.department = 'General'
      console.warn('Department still empty after assignment, defaulting to "General"')
    }

    // Add createdBy information
    body.createdBy = user?.name || 'Test User'
    body.createdById = user?.id || 'test-user-id'

    // Validate required fields
    if (!body.assetId || !body.title || !body.frequency) {
      return NextResponse.json(
        { success: false, message: 'Asset ID, title, and frequency are required' },
        { status: 400 }
      )
    }

    // Validate department is provided
    if (!body.department) {
      return NextResponse.json(
        { success: false, message: 'Department is required for schedule creation' },
        { status: 400 }
      )
    }

    // Ensure asset details are included for backend compatibility
    if (!body.assetName && body.assetId) {
      body.assetName = body.assetName || 'Asset'
    }

    // Debug: Log the body being sent
    console.log('Safety Inspection Schedule POST body:', JSON.stringify(body, null, 2))

    // Forward request to backend server
    const response = await fetch(`${SERVER_BASE_URL}/api/safety-inspection/schedules`, {
      method: 'POST',
      headers: {
        ...authHeader(request),
        'Content-Type': 'application/json',
        'X-User-Department': user?.department || 'General',
        'X-User-Name': user?.name || 'Test User',
      },
      body: JSON.stringify(body),
    })

    // Debug: Log the response
    console.log('Backend response status:', response.status)
    const responseText = await response.text()
    console.log('Backend response:', responseText)

    if (!response.ok) {
      try {
        const errorData = JSON.parse(responseText)
        return NextResponse.json(
          { success: false, message: errorData.message || 'Failed to create safety inspection schedule' },
          { status: response.status }
        )
      } catch {
        return NextResponse.json(
          { success: false, message: 'Failed to create safety inspection schedule' },
          { status: response.status }
        )
      }
    }

    try {
      const result = JSON.parse(responseText)

      // Ensure department is included in the response if backend doesn't return it
      if (result.success && result.data && !result.data.department) {
        console.log('Backend response missing department, adding from request body:', body.department)
        result.data.department = body.department
      }

      // Store performance data for assigned inspector
      if (result.success && body.assignedInspector && result.data && user) {
        try {
          // Make a call to our performance API to store the assignment
          await storeSafetyInspectionPerformanceData(body, result.data, user, request);

          // Create unified activity log entry (log tracking system)
          await createLogEntryServer({
            module: 'safety-inspection',
            entityId: result.data.id || result.data._id || 'unknown',
            entityName: body.title || 'Safety Inspection Schedule',
            action: 'create',
            actionDescription: getActionDescription('create', body.title || 'Safety Inspection Schedule', 'safety-inspection'),
            fieldsChanged: [],
            metadata: {
              type: 'schedule',
              assetId: body.assetId,
              assetName: body.assetName,
              department: body.department,
              frequency: body.frequency,
              priority: body.priority || 'medium',
              riskLevel: body.riskLevel,
              assignedInspector: body.assignedInspector
            }
          }, user, {
            ipAddress: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
            userAgent: request.headers.get('user-agent') || ''
          });

          // NOTE: No asset activity log is created for schedule creation (only for inspection completion/verification)
          // This prevents showing duration and affecting downtime calculations before inspection actually happens
          console.log('ℹ️ [Safety Inspection Schedule] - Schedule created, asset activity log will be created on inspection completion/verification');
        } catch (performanceError) {
          console.error('Error storing safety inspection performance data or activity log:', performanceError);
          // Don't fail the main request if performance tracking fails
        }
      }

      return NextResponse.json(result, { status: 201 })
    } catch {
      return NextResponse.json(
        { success: false, message: 'Invalid response from backend' },
        { status: 500 }
      )
    }
  }
}); 