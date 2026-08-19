import { NextRequest, NextResponse } from 'next/server';
import { escapeRegex } from '@/lib/escape-regex';
import { capPageSize } from '@/lib/pagination';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB, { connectToDatabase } from '@/lib/mongodb';
import Ticket from '@/models/Ticket';
import { ObjectId } from 'mongodb';
import { withAuth } from '@/lib/http/with-auth';

// Helper function to fetch asset details
async function fetchAssetDetails(assetId: string) {
  try {
    const { db } = await connectToDatabase();
    console.log('Fetching asset with ID:', assetId);
    
    // Validate ObjectId format
    if (!ObjectId.isValid(assetId)) {
      console.error('Invalid ObjectId format:', assetId);
      return null;
    }
    
    const asset = await db.collection('assets').findOne({ _id: new ObjectId(assetId) });
    if (asset) {
      const assetDetails = {
        id: asset._id.toString(),
        name: asset.assetName || asset.name || 'Unknown Asset',
        assetTag: asset.serialNo || asset.assetTag || '',
        type: asset.category || asset.type || '',
        location: asset.location || '',
        department: asset.department || '',
        status: asset.statusText || asset.status || 'Unknown'
      };
      console.log('Asset details:', assetDetails);
      return assetDetails;
    }
    return null;
  } catch (error) {
    console.error('Error fetching asset details:', error);
    return null;
  }
}

/**
 * A date-window bound from the query string, or null.
 *
 * Returns null for anything unparseable rather than passing it through: an Invalid Date reaching a
 * Mongoose query is a CastError, i.e. a malformed query string would 500 the tickets list.
 */
function parseBound(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export const GET = withAuth(async ({ request, user }) => {
  {
    const { searchParams } = new URL(request.url);
    
    // Parse query parameters
    const page = parseInt(searchParams.get('page') || '1');
    const limit = capPageSize(searchParams.get('limit'), 50);
    const search = searchParams.get('search');
    const status = searchParams.get('status');
    const priority = searchParams.get('priority');
    const department = searchParams.get('department');
    const reportType = searchParams.get('reportType');
    const equipmentId = searchParams.get('equipmentId'); // Add equipmentId filter
    const durationType = searchParams.get('durationType');
    const isOpenTicket = searchParams.get('isOpenTicket') === 'true';
    const sortBy = searchParams.get('sortBy') || 'loggedDateTime';
    const sortOrder = searchParams.get('sortOrder') === 'asc' ? 1 : -1;
    const startDate = parseBound(searchParams.get('startDate'));
    const endDate = parseBound(searchParams.get('endDate'));

    // Build the filter query.
    //
    // Every clause is AND-ed together. This block used to assign `filter.$or` directly, three
    // times over, so the LAST writer won: `?department=X` REPLACED the department scope (a
    // Production user could read Maintenance tickets by asking), and `search` was spread into
    // the same `$or`, turning the filter into "my department OR anything matching the search" —
    // so search returned every department's tickets. A later filter must NARROW the scope, never
    // replace it.
    const filter: any = {};
    const conditions: any[] = [];

    // Department scope. Keyed on accessLevel — the canonical rule. It used to key on `role`, so
    // ANY user whose role happened to be 'admin' (a department_admin included) was unscoped.
    if (user.accessLevel !== 'super_admin' && !isOpenTicket) {
      conditions.push({
        $or: [
          { department: user.department },
          { assignedDepartments: user.department },
          { isOpenTicket: true }
        ]
      });
    }

    // Apply additional filters
    if (search) {
      conditions.push({
        $or: [
          { ticketId: { $regex: escapeRegex(search), $options: 'i' } },
          { title: { $regex: escapeRegex(search), $options: 'i' } },
          { description: { $regex: escapeRegex(search), $options: 'i' } },
          { loggedBy: { $regex: escapeRegex(search), $options: 'i' } }
        ]
      });
    }

    if (status && status !== 'all') {
      filter.status = status;
    }

    if (priority && priority !== 'all') {
      filter.priority = priority;
    }

    if (department && department !== 'all') {
      conditions.push({
        $or: [
          { department: department },
          { assignedDepartments: department }
        ]
      });
    }

    if (reportType && reportType !== 'all') {
      filter[`reportType.${reportType}`] = true;
    }

    if (equipmentId && equipmentId !== 'all') {
      filter.equipmentId = equipmentId;
    }

    // Planned vs unplanned. On the model since the ticket schema was written, filterable nowhere.
    if (durationType && durationType !== 'all') {
      filter.durationType = durationType;
    }

    if (isOpenTicket) {
      filter.isOpenTicket = true;
    }

    // Date window.
    //
    // This route ACCEPTED `startDate`/`endDate` and ignored them — nothing here read them. The
    // reports layer has always passed both, so a report's headline counted every ticket ever logged
    // while its per-period series counted only the ones inside the window, and the page showed a
    // 92% completion rate above a chart reading 0% for every month.
    //
    // The bound is half-open (`$lt` on the end) to match how `lib/domain/reports/periods.ts` assigns
    // a row to a bucket, so a ticket can never be counted in two adjacent periods. `loggedDateTime`
    // is the ticket's own event time and the list's default sort key; `createdAt` covers rows
    // written before that field existed.
    if (startDate || endDate) {
      const bounds: Record<string, Date> = {};
      if (startDate) bounds.$gte = startDate;
      if (endDate) bounds.$lt = endDate;
      conditions.push({
        $or: [
          { loggedDateTime: bounds },
          { loggedDateTime: { $exists: false }, createdAt: bounds },
        ],
      });
    }

    if (conditions.length > 0) {
      filter.$and = conditions;
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Execute query with pagination and sorting
    const [tickets, totalCount] = await Promise.all([
      Ticket.find(filter)
        .sort({ [sortBy]: sortOrder })
        .skip(skip)
        .limit(limit)
        .lean(),
      Ticket.countDocuments(filter)
    ]);

    // Transform the tickets to match frontend expectations with asset details
    const transformedTickets = await Promise.all(
      tickets.map(async (ticket: any, index) => {
        // Fetch asset details if equipmentId exists
        let asset = null;
        if (ticket.equipmentId) {
          asset = await fetchAssetDetails(ticket.equipmentId);
        }

        return {
          ...ticket,
          id: (ticket._id as any).toString(),
          subject: ticket.title, // Map title back to subject for frontend compatibility
          
          // Generate ticketId for legacy tickets that don't have one
          ticketId: ticket.ticketId || `TKT-LEGACY-${index + 1}`,
          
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
          
          // Ensure statusApproval is included in frontend data
          statusApproval: ticket.statusApproval || { pending: false },
          
          _id: undefined // Remove _id to avoid confusion
        };
      })
    );

    // Calculate pagination info
    const totalPages = Math.ceil(totalCount / limit);
    const hasNext = page < totalPages;
    const hasPrevious = page > 1;

    return NextResponse.json({
      success: true,
      data: {
        tickets: transformedTickets,
        pagination: {
          currentPage: page,
          totalPages,
          totalCount,
          hasNext,
          hasPrevious
        }
      },
      message: 'Tickets retrieved successfully'
    }, { status: 200 });
  }
});

export const POST = withAuth(async ({ request, user }) => {
  {


    const body = await request.json();
    
    // Add user information to ticket data
    if (!body.loggedBy) {
      body.loggedBy = user?.name || 'Test User';
    }

    // Add department to data if not provided (use user's department unless admin specifies different)
    if (!body.department) {
      body.department = user?.department || 'General';
    }

    // Add company if not provided
    if (!body.company) {
      body.company = 'Default Company';
    }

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

    // Ensure required backend fields are present
    if (!body.createdBy) {
      body.createdBy = user?.name || 'Test User';
    }

    if (!body.category) {
      // Generate category from report type if not provided
      if (body.reportType.service) body.category = 'service';
      else if (body.reportType.maintenance) body.category = 'maintenance';
      else if (body.reportType.incident) body.category = 'incident';
      else if (body.reportType.breakdown) body.category = 'breakdown';
      else body.category = 'general';
    }

    // Ensure priority is lowercase
    if (body.priority) {
      body.priority = body.priority.toLowerCase();
    }

    // Create the ticket data object
    const ticketData = {
      title: body.title || body.subject, // Use title if provided, otherwise use subject
      description: body.description,
      priority: body.priority,
      status: body.status || 'open',
      category: body.category,
      loggedDateTime: body.loggedDateTime ? new Date(body.loggedDateTime) : new Date(),
      loggedBy: body.loggedBy,
      createdBy: body.createdBy,
      company: body.company,
      department: body.department,
      area: body.area,
      inCharge: body.inCharge,
      equipmentId: body.equipmentId,
      reportedVia: body.reportedVia,
      reportType: body.reportType,
      solution: body.solution,
      isOpenTicket: body.isOpenTicket || false,
      assignedDepartments: body.assignedDepartments || [],
      assignedUsers: body.assignedUsers || [],
      images: body.images || [],
      videos: body.videos || []
    };

    // Create the ticket
    const ticket = new Ticket(ticketData);
    const savedTicket = await ticket.save();

    // Create activity log entry for all tickets (asset-based or general)
    try {
      const protocol = request.headers.get('x-forwarded-proto') || 'http';
      const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || 'localhost:3000';
      const baseUrl = `${protocol}://${host}`;
      
      console.log('🚀 [Ticket] - Creating activity log for ticket creation');
      
      // Fetch asset details for activity log if ticket has an asset
      let assetName = 'General Ticket';
      let assetTag = '';
      let assetId = savedTicket.equipmentId || 'general';
      
      if (savedTicket.equipmentId) {
        try {
          const { db } = await connectToDatabase();
          if (ObjectId.isValid(savedTicket.equipmentId)) {
            const assetDoc = await db.collection('assets').findOne({ _id: new ObjectId(savedTicket.equipmentId) });
            if (assetDoc) {
              assetName = assetDoc.assetName || assetDoc.name || 'Unknown Asset';
              assetTag = assetDoc.serialNo || assetDoc.assetTag || '';
            }
          }
        } catch (assetError) {
          console.error('Error fetching asset for activity log:', assetError);
        }
      }
        
        // NOTE: No asset activity log is created for ticket creation (only for completion/verification)
        // This prevents showing duration and affecting downtime calculations before work actually starts
        console.log('ℹ️ [Ticket] - Ticket created, asset activity log will be created on completion/verification');
    } catch (error) {
      console.error('❌ [Ticket] - Error in ticket creation process:', error);
      // Don't fail the main operation
    }

    // Transform the response to match frontend expectations
    const response = {
      ...savedTicket.toJSON(),
      subject: savedTicket.title // Add subject field for frontend compatibility
    };

    return NextResponse.json({
      success: true,
      data: {
        ticket: response,
        ticketId: savedTicket.ticketId
      },
      message: 'Ticket created successfully'
    }, { status: 201 });
  }
}); 