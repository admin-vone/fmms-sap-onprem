import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB, { connectToDatabase } from '@/lib/mongodb';
import Ticket from '@/models/Ticket';
import { ObjectId } from 'mongodb';
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';


export const GET = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {

    const { id } = await context.params;
    
    // Fetch ticket from local MongoDB
    const ticket = await Ticket.findById(id).lean() as any;

    if (!ticket) {
      return NextResponse.json(
        { success: false, message: 'Ticket not found' },
        { status: 404 }
      );
    }

    // Check if user has permission to view this ticket
    if (user && user.accessLevel !== 'super_admin' && !ticket.isOpenTicket) {
      const hasAccess = 
        ticket.department === user.department ||
        ticket.assignedDepartments?.includes(user.department) ||
        ticket.assignedUsers?.includes(user.name);

      if (!hasAccess) {
        return NextResponse.json(
          { success: false, message: 'Access denied - You do not have permission to view this ticket' },
          { status: 403 }
        );
      }
    }

    // Fetch asset details if equipmentId exists
    let asset = null;
    if (ticket.equipmentId) {
      try {
        const { db } = await connectToDatabase();
        console.log('Fetching asset with ID:', ticket.equipmentId);
        
        // Validate ObjectId format
        if (!ObjectId.isValid(ticket.equipmentId)) {
          console.error('Invalid ObjectId format:', ticket.equipmentId);
        } else {
          const assetDoc = await db.collection('assets').findOne({ _id: new ObjectId(ticket.equipmentId) });
          
          if (assetDoc) {
            asset = {
              id: assetDoc._id.toString(),
              name: assetDoc.assetName || assetDoc.name || 'Unknown Asset',
              assetTag: assetDoc.serialNo || assetDoc.assetTag || '',
              type: assetDoc.category || assetDoc.type || '',
              location: assetDoc.location || '',
              department: assetDoc.department || '',
              status: assetDoc.statusText || assetDoc.status || 'Unknown'
            };
            console.log('Asset details:', asset);
          }
        }
      } catch (error) {
        console.error('Error fetching asset details:', error);
      }
    }

    // Transform the ticket to match frontend expectations
    const transformedTicket = {
      ...ticket,
      id: (ticket._id as any).toString(),
      subject: ticket.title, // Map title to subject for frontend compatibility
      
      // Generate ticketId for legacy tickets that don't have one
      ticketId: ticket.ticketId || `TKT-LEGACY-1`,
      
      // Include asset details
      asset,
      
      // Ensure reportType always exists with proper structure
      reportType: ticket.reportType || {
        service: ticket.category === 'service',
        maintenance: ticket.category === 'maintenance',
        incident: ticket.category === 'incident',
        breakdown: ticket.category === 'breakdown'
      },
      
      // Ensure date fields are properly formatted
      loggedDateTime: ticket.loggedDateTime || ticket.createdAt || new Date().toISOString(),
      
      // Map loggedBy field - use loggedBy if exists, otherwise fallback to createdBy
      loggedBy: ticket.loggedBy || ticket.createdBy || 'Unknown User',
      
      // Ensure other required fields have fallbacks
      assignedDepartments: ticket.assignedDepartments || [],
      assignedUsers: ticket.assignedUsers || [],
      activityLog: ticket.activityLog || [],
      
      // Ensure required string fields exist
      company: ticket.company || 'Unknown Company',
      area: ticket.area || 'Unknown Area',
      inCharge: ticket.inCharge || 'Unknown',
      reportedVia: ticket.reportedVia || 'Web Portal',
      
      _id: undefined // Remove _id to avoid confusion
    };

    return NextResponse.json({ 
      success: true, 
      data: transformedTicket 
    }, { status: 200 });
  }
});

export const PUT = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {

    const { id } = await context.params;
    const body = await request.json();

    // Validate required fields - check both frontend and backend field names
    if ((!body.subject && !body.title) || !body.description) {
      return NextResponse.json(
        { success: false, message: 'Subject/Title and description are required' },
        { status: 400 }
      );
    }

    // Validate that at least one report type is selected
    const hasReportType = body.reportType && (
      body.reportType.service || 
      body.reportType.maintenance || 
      body.reportType.incident || 
      body.reportType.breakdown
    );

    if (!hasReportType) {
      return NextResponse.json(
        { success: false, message: 'At least one report type must be selected' },
        { status: 400 }
      );
    }

    // Find the ticket
    const ticket = await Ticket.findById(id) as any;
    if (!ticket) {
      return NextResponse.json(
        { success: false, message: 'Ticket not found' },
        { status: 404 }
      );
    }

    // Check if user has permission to update this ticket
    if (user && user.accessLevel !== 'super_admin') {
      const hasAccess =
        ticket.department === user.department ||
        ticket.assignedDepartments?.includes(user.department) ||
        ticket.assignedUsers?.includes(user.name);

      if (!hasAccess) {
        return NextResponse.json(
          { success: false, message: 'Access denied - You do not have permission to update this ticket' },
          { status: 403 }
        );
      }

      // Department membership alone is NOT enough for a normal user. The check above admits anyone
      // who merely shares the ticket's department, so any technician could open any colleague's
      // ticket by URL and overwrite its description, priority or status — demonstrated end to end
      // (PUT 200, change persisted). A normal user may edit only what they raised or were given.
      if (user.accessLevel !== 'department_admin') {
        const isOwnWork =
          (ticket.createdBy && String(ticket.createdBy) === String(user.id)) ||
          (ticket.loggedBy && ticket.loggedBy === user.name) ||
          ticket.assignedUsers?.includes(user.name);

        if (!isOwnWork) {
          return NextResponse.json(
            {
              success: false,
              message: 'Access denied - you can only edit tickets you raised or are assigned to',
            },
            { status: 403 }
          );
        }
      }
    }

    // Prevent updating if ticket is verified or cancelled
    if (ticket.status === 'verified' || ticket.adminVerified) {
      return NextResponse.json(
        { success: false, message: 'Verified tickets cannot be modified' },
        { status: 403 }
      );
    }
    
    if (ticket.status === 'cancelled') {
        return NextResponse.json(
            { success: false, message: 'Cancelled tickets cannot be modified' },
            { status: 403 }
        );
    }

    // A normal user does not set status here. Status changes belong to PATCH
    // `/api/tickets/[id]/status`, which parks a non-admin's change as `statusApproval.pending` for
    // an admin to approve. This route applied `body.status` with no role check at all, so the whole
    // two-tier flow could be walked straight past — the work dialog did exactly that. The client now
    // splits the two calls; this is the backstop for anything calling the API directly.
    if (
      body.status &&
      String(body.status).toLowerCase() !== ticket.status &&
      user &&
      user.accessLevel !== 'super_admin' &&
      user.accessLevel !== 'department_admin'
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Status changes must be submitted for approval, not saved directly',
        },
        { status: 403 }
      );
    }

    // Update ticket fields
    if (body.title || body.subject) ticket.title = body.title || body.subject;
    if (body.description) ticket.description = body.description;
    if (body.priority) ticket.priority = body.priority.toLowerCase();
    if (body.status) ticket.status = body.status.toLowerCase();
    if (body.department) ticket.department = body.department;
    if (body.area) ticket.area = body.area;
    if (body.inCharge) ticket.inCharge = body.inCharge;
    if (body.equipmentId !== undefined) ticket.equipmentId = body.equipmentId;
    if (body.solution !== undefined) ticket.solution = body.solution;
    if (body.reportType) ticket.reportType = body.reportType;
    if (body.isOpenTicket !== undefined) ticket.isOpenTicket = body.isOpenTicket;
    if (body.assignedDepartments) ticket.assignedDepartments = body.assignedDepartments;
    if (body.assignedUsers) ticket.assignedUsers = body.assignedUsers;
    if (body.images !== undefined) {
      console.log('🖼️ Updating ticket images:', body.images?.length || 0, 'images');
      ticket.images = body.images;
    }

    // Handle time tracking fields
    if (body.startTime !== undefined) ticket.startTime = body.startTime;
    if (body.endTime !== undefined) ticket.endTime = body.endTime;
    if (body.duration !== undefined) ticket.duration = body.duration;
    if (body.durationType !== undefined) ticket.durationType = body.durationType;
    if (body.attendingDate !== undefined) ticket.attendingDate = body.attendingDate;

    // Ensure activityLog is initialized as an array (for legacy tickets)
    if (!ticket.activityLog || !Array.isArray(ticket.activityLog)) {
      ticket.activityLog = [];
    }

    // Add activity log entry for update
    let activityRemarks = 'Ticket updated';
    let activityAction = 'Updated';
    
    // If this is a time tracking update, use specific activity log entry
    if (body.activityLogEntry) {
      activityRemarks = body.activityLogEntry.remarks || activityRemarks;
      activityAction = body.activityLogEntry.action || activityAction;
    }
    
    ticket.activityLog.push({
      date: new Date(),
      duration: body.activityLogEntry?.duration || body.duration,
      loggedBy: user?.name || 'System',
      remarks: activityRemarks,
      action: activityAction
    });

    // Save the updated ticket
    const updatedTicket = await ticket.save();

    // Create asset activity log entry if ticket has an asset
    if (updatedTicket.equipmentId) {
      try {
        const protocol = request.headers.get('x-forwarded-proto') || 'http';
        const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || 'localhost:3000';
        const baseUrl = `${protocol}://${host}`;
        
        console.log('🚀 [Ticket Update] - Creating activity log for ticket update');
        
        // Fetch asset details for activity log
        let assetName = 'Unknown Asset';
        let assetTag = '';
        try {
          const { db } = await connectToDatabase();
          if (ObjectId.isValid(updatedTicket.equipmentId)) {
            const assetDoc = await db.collection('assets').findOne({ _id: new ObjectId(updatedTicket.equipmentId) });
            if (assetDoc) {
              assetName = assetDoc.assetName || assetDoc.name || 'Unknown Asset';
              assetTag = assetDoc.serialNo || assetDoc.assetTag || '';
            }
          }
        } catch (assetError) {
          console.error('Error fetching asset for activity log:', assetError);
        }
        
        const activityLogResponse = await fetch(`${baseUrl}/api/activity-logs`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': request.headers.get('Authorization') || '',
            'Cookie': request.headers.get('Cookie') || '',
          },
          body: JSON.stringify({
            assetId: updatedTicket.equipmentId,
            assetName: assetName,
            assetTag: assetTag,
            module: 'tickets',
            action: 'updated',
            title: 'Ticket Updated',
            description: `Ticket details updated: ${updatedTicket.title || updatedTicket.subject}`,
            assignedTo: user?.id || '',
            assignedToName: user?.name || 'Unknown User',
            priority: updatedTicket.priority.toLowerCase() as any,
            status: 'in_progress',
            recordId: updatedTicket._id.toString(),
            recordType: 'ticket_update',
            metadata: {
              ticketId: updatedTicket.ticketId,
              department: updatedTicket.department,
              area: updatedTicket.area,
              inCharge: updatedTicket.inCharge,
              ticketStatus: updatedTicket.status,
              updateType: 'details_modified',
              duration: updatedTicket.duration || 0, // Duration in minutes from ticket
              durationType: updatedTicket.durationType || 'unplanned' // Tickets are typically unplanned unless specified
            }
          })
        });
        
        if (activityLogResponse.ok) {
          console.log('✅ [Ticket Update] - Activity log created for ticket update');
        } else {
          console.error('❌ [Ticket Update] - Activity log creation failed:', await activityLogResponse.text());
        }
      } catch (error) {
        console.error('❌ [Ticket Update] - Failed to create activity log:', error);
        // Don't fail the main operation if activity log creation fails
      }
    }

    // Transform the response to match frontend expectations
    const transformedTicket = {
      ...updatedTicket.toJSON(),
      id: updatedTicket._id.toString(),
      subject: updatedTicket.title,
      _id: undefined
    };

    return NextResponse.json({
      success: true,
      data: transformedTicket,
      message: 'Ticket updated successfully'
    }, { status: 200 });
  }
});

export const DELETE = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {

    const { id } = await context.params;

    console.log(`Attempting to delete ticket: ${id}`);

    try {
      // Forward request to backend server
      const response = await fetch(`${SERVER_BASE_URL}/api/tickets/${id}`, {
        method: 'DELETE',
        headers: {
          // Express runs validateJWT on this router, so without the Bearer it answered 401 — and the
          // global 401 interceptor in components/auth-guard.tsx reads any 401 as an expired session,
          // so deleting a ticket LOGGED THE USER OUT and deleted nothing. The x-user-* headers are
          // context, never auth. The POST in this same file already forwarded it; DELETE did not.
          ...authHeader(request),
          'Content-Type': 'application/json',
          'X-User-Department': user?.department || 'General',
          'X-User-Name': user?.name || 'Test User',
        },
        // Add timeout to prevent hanging
        signal: AbortSignal.timeout(10000)
      });

      if (response.status === 404) {
        // Handle case where ticket doesn't exist in backend
        console.log(`Ticket ${id} not found in backend, checking local database...`);
        
        const localTicket = await Ticket.findByIdAndDelete(id);
        
        if (localTicket) {
          console.log(`Successfully deleted ticket ${id} from local database`);
          return NextResponse.json({
            success: true,
            message: 'Ticket deleted successfully'
          }, { status: 200 });
        } else {
          return NextResponse.json({
            success: false,
            message: 'Ticket not found'
          }, { status: 404 });
        }
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error(`Backend delete failed with status ${response.status}:`, errorData);

        // There used to be a "fallback" here: on ANY 500 from Express, this route deleted the ticket
        // itself with findByIdAndDelete and reported success. That is not resilience — both tiers share
        // the same MongoDB, so it was a raw delete that SKIPPED the backend's authorization checks and
        // any cleanup of related records, triggered by nothing more specific than a transient error.
        // A delete must never succeed by accident. If the backend failed, say so and keep the row.
        return NextResponse.json(
          { success: false, message: errorData.message || 'Failed to delete ticket' },
          { status: response.status }
        );
      }

      const result = await response.json();
      console.log(`Successfully deleted ticket ${id} via backend`);
      return NextResponse.json(result, { status: 200 });
    } catch (backendError) {
      console.warn(`Backend server unavailable for delete operation:`, backendError);
      
      // Fallback to local database deletion
      try {
        await connectDB();
        const localTicket = await Ticket.findByIdAndDelete(id);
        
        if (localTicket) {
          console.log(`Successfully deleted ticket ${id} from local database (backend unavailable)`);
          return NextResponse.json({
            success: true,
            message: 'Ticket deleted successfully (backend unavailable, used local database)'
          }, { status: 200 });
        } else {
          return NextResponse.json({
            success: false,
            message: 'Ticket not found in local database'
          }, { status: 404 });
        }
      } catch (localError) {
        console.error('Local database deletion also failed:', localError);
        return NextResponse.json({
          success: false,
          message: 'Failed to delete ticket from both backend and local database'
        }, { status: 500 });
      }
    }
  }
}); 