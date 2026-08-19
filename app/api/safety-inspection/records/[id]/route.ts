import { NextRequest, NextResponse } from 'next/server'
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers'
import { activityLogApi } from '@/lib/activity-log-api'
import type { SafetyInspectionRecord } from '@/types/safety-inspection'
import { createLogEntryServer, getActionDescription } from '@/lib/log-tracking'
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';


// Base URL for the backend server

export const GET = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {
    const { id } = await context.params;


    // Forward request to backend server
    const response = await fetch(`${SERVER_BASE_URL}/api/safety-inspection/records/${id}`, {
      method: 'GET',
      headers: {
        ...authHeader(request),
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to fetch safety inspection record' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, { status: 200 });

  }
});

export const PUT = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {
    const { id } = await context.params;
    const body = await request.json();


    // Forward request to backend server
    const response = await fetch(`${SERVER_BASE_URL}/api/safety-inspection/records/${id}`, {
      method: 'PUT',
      headers: {
        ...authHeader(request),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to update safety inspection record' },
        { status: response.status }
      );
    }

    const data = await response.json();

    // Create activity log for update
    if (data.success && data.data && body.assetId) {
      try {
        console.log('🚀 [Safety Inspection] - Creating update activity log');

        await activityLogApi.create({
          assetId: body.assetId,
          assetName: body.assetName,
          assetTag: body.assetTag,
          module: 'safety_inspection',
          action: 'updated',
          title: 'Safety Inspection Updated',
          description: `Safety inspection record updated by ${user.name}`,
          assignedTo: body.inspectorId,
          assignedToName: body.inspector,
          priority: 'medium',
          status: body.status || 'in_progress',
          recordId: id,
          recordType: 'inspection_record',
          metadata: {
            complianceScore: body.overallComplianceScore,
            violations: body.violations?.length || 0,
            duration: body.actualDuration,
            notes: body.inspectorNotes
          }
        });

        console.log('✅ [Safety Inspection] - Update activity log created');

        // Create unified activity log entry for record update
        await createLogEntryServer({
          module: 'safety-inspection',
          entityId: id,
          entityName: `Safety Inspection Record - ${body.assetName}`,
          action: 'update',
          actionDescription: getActionDescription('update', `Safety Inspection Record - ${body.assetName}`, 'safety-inspection'),
          fieldsChanged: [], // Field changes would need original data comparison
          metadata: {
            type: 'record',
            assetId: body.assetId,
            assetName: body.assetName,
            department: body.department,
            inspector: body.inspector,
            status: body.status,
            complianceStatus: body.complianceStatus,
            overallComplianceScore: body.overallComplianceScore
          }
        }, user, {
          ipAddress: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
          userAgent: request.headers.get('user-agent') || ''
        });
      } catch (error) {
        console.error('❌ [Safety Inspection] - Failed to create activity logs:', error);
      }
    }

    return NextResponse.json(data, { status: 200 });

  }
});

export const DELETE = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {
    const { id } = await context.params;


    // Forward request to backend server
    const response = await fetch(`${SERVER_BASE_URL}/api/safety-inspection/records/${id}`, {
      method: 'DELETE',
      headers: {
        ...authHeader(request),
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { success: false, message: errorData.message || 'Failed to delete safety inspection record' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, { status: 200 });

  }
}); 