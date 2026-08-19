import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { escapeRegex } from '@/lib/escape-regex';
import { capPageSize } from '@/lib/pagination';
import { revalidatePath } from 'next/cache';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB from '@/lib/mongodb';
import ShiftDetail from '@/models/ShiftDetail';


export const GET = withAuth(async ({ request, user, scope }) => {
  {

    // Extract query parameters
    const url = new URL(request.url);
    const searchTerm = url.searchParams.get('search');
    const shiftTypeFilter = url.searchParams.get('shiftType');
    const statusFilter = url.searchParams.get('status');
    const locationFilter = url.searchParams.get('location');
    const departmentFilter = url.searchParams.get('department');
    const page = parseInt(url.searchParams.get('page') || '1');
    const limit = capPageSize(url.searchParams.get('limit'), 10);

    // Build query for MongoDB
    let query: any = {};

    // Add department filter for non-super_admin users
    Object.assign(query, scope({}));
    if (user.accessLevel === 'super_admin' && departmentFilter && departmentFilter !== 'all') query.department = departmentFilter;

    // Add search filter
    if (searchTerm) {
      query.$or = [
        { employeeName: { $regex: escapeRegex(searchTerm), $options: 'i' } },
        { email: { $regex: escapeRegex(searchTerm), $options: 'i' } },
        { department: { $regex: escapeRegex(searchTerm), $options: 'i' } },
        { role: { $regex: escapeRegex(searchTerm), $options: 'i' } }
      ];
    }

    // Add other filters
    if (shiftTypeFilter && shiftTypeFilter !== 'all') {
      query.shiftType = shiftTypeFilter;
    }

    if (statusFilter && statusFilter !== 'all') {
      query.status = statusFilter;
    }

    if (locationFilter && locationFilter !== 'all') {
      query.location = { $regex: locationFilter, $options: 'i' };
    }

    // Get total count for pagination
    const totalCount = await ShiftDetail.countDocuments(query);
    const totalPages = Math.ceil(totalCount / limit);
    const skip = (page - 1) * limit;

    // Fetch shift details from MongoDB using Mongoose with pagination
    const shiftDetails = await ShiftDetail.find(query)
      .skip(skip)
      .limit(limit)
      .lean();

    // Transform data to match expected format
    const formattedShiftDetails = shiftDetails.map((shift: any) => ({
      id: shift._id.toString(),
      employeeId: shift.employeeId,
      employeeName: shift.employeeName,
      email: shift.email,
      phone: shift.phone,
      department: shift.department,
      role: shift.role,
      shiftType: shift.shiftType,
      shiftStartTime: shift.shiftStartTime,
      shiftEndTime: shift.shiftEndTime,
      workDays: shift.workDays || [],
      supervisor: shift.supervisor || '',
      location: shift.location || 'Not assigned',
      status: shift.status,
      joinDate: shift.joinDate,
      avatar: shift.avatar || '/placeholder-user.jpg',
      effectiveDate: shift.effectiveDate || shift.createdAt,
      createdAt: shift.createdAt,
      updatedAt: shift.updatedAt
    }));

    const response_data = {
      success: true,
      data: {
        shiftDetails: formattedShiftDetails,
        pagination: {
          currentPage: page,
          totalPages: totalPages,
          totalCount: totalCount,
          hasNext: page < totalPages,
          hasPrevious: page > 1,
        },
      },
      message: 'Shift details retrieved successfully from shiftdetails collection',
    };

    return NextResponse.json(response_data, { status: 200 });

  }
});

export const POST = withAuth(async ({ request, user, scope }) => {
  {

    const body = await request.json();

    // Add department to data (use user's department unless super_admin specifies different)
    if (!body.department || user.accessLevel !== 'super_admin') {
      body.department = user.department;
    }


    // Check if shift detail already exists for this employee
    // First check for exact match (same employeeId + same email + same name) - this should be an update
    const exactMatch = await ShiftDetail.findOne({
      employeeId: String(body.employeeId),
      email: body.email,
      employeeName: body.employeeName
    }).lean();

    if (exactMatch) {
      console.log('Found exact match shift detail for:', (exactMatch as any).employeeName);
      return NextResponse.json({
        success: false,
        message: 'Shift detail already exists for this employee. Please edit the existing shift detail instead of creating a new one.',
        existingShiftDetail: {
          id: (exactMatch as any)._id.toString(),
          employeeName: (exactMatch as any).employeeName,
          email: (exactMatch as any).email,
          department: (exactMatch as any).department
        }
      }, { status: 409 });
    }

    // Check for email conflict (email should be unique across all shift details)
    const emailConflict = await ShiftDetail.findOne({
      email: body.email
    }).lean();

    if (emailConflict) {
      console.log('Found email conflict with existing shift detail for:', (emailConflict as any).employeeName);
      return NextResponse.json({
        success: false,
        message: `Email ${body.email} is already associated with another employee's shift detail (${(emailConflict as any).employeeName}). Please use a different email or edit the existing shift detail.`,
        existingShiftDetail: {
          id: (emailConflict as any)._id.toString(),
          employeeName: (emailConflict as any).employeeName,
          email: (emailConflict as any).email,
          department: (emailConflict as any).department
        }
      }, { status: 409 });
    }

    // Check for employeeId conflict and generate a unique one if needed
    let finalEmployeeId = String(body.employeeId || Date.now());
    const employeeIdConflict = await ShiftDetail.findOne({
      employeeId: finalEmployeeId
    }).lean();

    if (employeeIdConflict) {
      // If the conflicting employee has different details, generate a new unique employeeId
      if ((employeeIdConflict as any).employeeName !== body.employeeName || 
          (employeeIdConflict as any).email !== body.email) {
        
        console.log(`EmployeeId ${finalEmployeeId} is already used by ${(employeeIdConflict as any).employeeName}. Generating new unique ID for ${body.employeeName}.`);
        
        // Generate a unique employeeId by combining original ID with timestamp
        finalEmployeeId = `${body.employeeId}_${Date.now()}`;
        
        // Ensure this new ID is also unique (extremely unlikely to conflict, but just in case)
        let attempts = 0;
        while (await ShiftDetail.findOne({ employeeId: finalEmployeeId }).lean() && attempts < 5) {
          finalEmployeeId = `${body.employeeId}_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
          attempts++;
        }
        
        console.log(`Generated unique employeeId: ${finalEmployeeId} for ${body.employeeName}`);
      }
    }

    // Validate required fields
    const missingEmployeeFields = [];
    if (!body.employeeName) missingEmployeeFields.push('employeeName');
    if (!body.email) missingEmployeeFields.push('email');
    if (!body.phone) missingEmployeeFields.push('phone');
    if (!body.department) missingEmployeeFields.push('department');
    
    if (missingEmployeeFields.length > 0) {
      return NextResponse.json(
        { 
          success: false, 
          message: `Validation failed: Missing required employee fields: ${missingEmployeeFields.join(', ')}`,
          missingFields: missingEmployeeFields 
        },
        { status: 400 }
      );
    }

    // Validate shift info fields
    const missingShiftFields = [];
    if (!body.shiftType) missingShiftFields.push('shiftType');
    if (!body.shiftStartTime) missingShiftFields.push('shiftStartTime');
    if (!body.shiftEndTime) missingShiftFields.push('shiftEndTime');
    if (!body.workDays || body.workDays.length === 0) missingShiftFields.push('workDays');
    
    if (missingShiftFields.length > 0) {
      return NextResponse.json(
        { 
          success: false, 
          message: `Validation failed: Missing required shift fields: ${missingShiftFields.join(', ')}`,
          missingFields: missingShiftFields 
        },
        { status: 400 }
      );
    }

    // Create new shift detail document for shiftdetails collection
    const shiftDetailData = {
      employeeId: finalEmployeeId,
      employeeName: body.employeeName,
      email: body.email,
      phone: body.phone,
      department: body.department,
      role: body.role || 'Employee',
      status: body.status || 'active',
      supervisor: body.supervisor || '',
      shiftType: body.shiftType,
      shiftStartTime: body.shiftStartTime,
      shiftEndTime: body.shiftEndTime,
      workDays: body.workDays,
      location: body.location || 'Not assigned',
      joinDate: body.joinDate || new Date().toISOString().split('T')[0],
      avatar: '/placeholder-user.jpg',
      effectiveDate: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    console.log('Creating new shift detail in shiftdetails collection:', shiftDetailData);

    // Create new shift detail using Mongoose
    const createdShiftDetail = await ShiftDetail.create(shiftDetailData);

    // Format response to match expected structure
    const responseData = {
      id: createdShiftDetail._id.toString(),
      employeeId: createdShiftDetail.employeeId,
      employeeName: createdShiftDetail.employeeName,
      email: createdShiftDetail.email,
      phone: createdShiftDetail.phone,
      department: createdShiftDetail.department,
      role: createdShiftDetail.role,
      shiftType: createdShiftDetail.shiftType,
      shiftStartTime: createdShiftDetail.shiftStartTime,
      shiftEndTime: createdShiftDetail.shiftEndTime,
      workDays: createdShiftDetail.workDays,
      supervisor: createdShiftDetail.supervisor,
      location: createdShiftDetail.location,
      status: createdShiftDetail.status,
      joinDate: createdShiftDetail.joinDate,
      avatar: createdShiftDetail.avatar,
      effectiveDate: createdShiftDetail.effectiveDate,
      createdAt: createdShiftDetail.createdAt,
      updatedAt: createdShiftDetail.updatedAt
    };

    // Revalidate relevant paths after successful creation
    revalidatePath('/shift-details');

    return NextResponse.json({
      success: true,
      data: responseData,
      message: 'Shift detail created successfully in shiftdetails collection',
    }, { status: 201 });

  }
});