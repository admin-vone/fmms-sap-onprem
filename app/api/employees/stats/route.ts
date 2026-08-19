import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { getUserContext } from '@/lib/auth-helpers';

export const GET = withAuth(async ({ request, user, scope }) => {
  {

    // Connect to MongoDB
    const { db } = await connectToDatabase();

    // Build filter based on user access level
    const filter: any = {};
    Object.assign(filter, scope({}));

    // Get employee statistics
    const [
      totalEmployees,
      activeEmployees,
      inactiveEmployees,
      onLeaveEmployees,
      departmentBreakdown
    ] = await Promise.all([
      // Total employees
      db.collection('employees').countDocuments(filter),
      
      // Active employees
      db.collection('employees').countDocuments({ ...filter, status: 'active' }),
      
      // Inactive employees
      db.collection('employees').countDocuments({ ...filter, status: 'inactive' }),
      
      // Employees on leave
      db.collection('employees').countDocuments({ ...filter, status: 'on-leave' }),
      
      // Department breakdown, SCOPED rather than withheld.
      //
      // This used to be `super_admin ? aggregate(...) : []`, and the empty array went to the one
      // role that needs it most: `components/employees/employee-stats-widget.tsx:109` does
      // `departmentBreakdown.find(dept => dept._id === user.department)` — a lookup that exists
      // purely to show a department admin THEIR OWN number, and which returned undefined for every
      // department admin. `shift-stats-widget.tsx:113` does the same.
      //
      // Applying `filter` (already department-scoped by `scope({})` above) gives a super admin every
      // department as before, and a department admin exactly one row: their own. No role sees a
      // department it could not already count.
      db.collection('employees').aggregate([
        { $match: filter },
        { $group: { _id: '$department', count: { $sum: 1 }, activeCount: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } } } }
      ]).toArray()
    ]);

    return NextResponse.json({
      success: true,
      data: {
        totalEmployees,
        activeEmployees,
        inactiveEmployees,
        onLeaveEmployees,
        departmentBreakdown
      },
      message: 'Employee statistics retrieved successfully'
    }, { status: 200 });

  }
}); 