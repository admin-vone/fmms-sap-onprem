import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { connectToDatabase } from '@/lib/mongodb';

export const GET = withAuth(async ({ request, user }) => {
  {

    // Connect directly to MongoDB
    const { db } = await connectToDatabase();

    // Two queries total. This used to run two countDocuments PER department
    // (2N+2 round trips); the per-department counts come from one $group instead.
    const [departments, employeeCounts] = await Promise.all([
      db.collection('departments').find({}).project({ name: 1 }).toArray(),
      db.collection('employees').aggregate([
        {
          $group: {
            _id: '$department',
            employeeCount: { $sum: 1 },
            activeEmployeeCount: {
              $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] },
            },
          },
        },
      ]).toArray(),
    ]);

    const countsByDepartment = new Map(
      employeeCounts.map((row) => [row._id, row])
    );

    const departmentStats = departments.map((dept) => {
      const counts = countsByDepartment.get(dept.name);
      const employeeCount = counts?.employeeCount ?? 0;
      const activeEmployeeCount = counts?.activeEmployeeCount ?? 0;

      return {
        departmentId: dept._id.toString(),
        departmentName: dept.name,
        employeeCount,
        activeEmployeeCount,
        inactiveEmployeeCount: employeeCount - activeEmployeeCount
      };
    });

    // Totals cover every employee, including any whose department has no
    // `departments` row — same as the countDocuments() calls they replace.
    const totalDepartments = departments.length;
    const totalEmployees = employeeCounts.reduce((sum, row) => sum + row.employeeCount, 0);
    const totalActiveEmployees = employeeCounts.reduce((sum, row) => sum + row.activeEmployeeCount, 0);
    const averageEmployeesPerDepartment = totalDepartments > 0 ? Math.round(totalEmployees / totalDepartments) : 0;
    
    return NextResponse.json({
      success: true,
      data: {
        totalDepartments,
        totalEmployees,
        totalActiveEmployees,
        averageEmployeesPerDepartment,
        departmentStats
      },
      message: 'Department statistics retrieved successfully'
    }, { status: 200 });
  }
});