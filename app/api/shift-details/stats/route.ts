import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB from '@/lib/mongodb';
import ShiftDetail from '@/models/ShiftDetail';


export const GET = withAuth(async ({ request, user, scope }) => {
  {


    // Build query for MongoDB - filter by department for non-super_admin users
    let query: any = {};
    Object.assign(query, scope({}));

    // All counting happens in MongoDB. Loading every shift document to count it in
    // JavaScript is what this endpoint used to do, and it grows with the collection.
    const countIf = (field: string, value: string) => ({
      $sum: { $cond: [{ $eq: [`$${field}`, value] }, 1, 0] },
    });

    const [result] = await ShiftDetail.aggregate([
      { $match: query },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalEmployees: { $sum: 1 },
                activeEmployees: countIf('status', 'active'),
                inactiveEmployees: countIf('status', 'inactive'),
                onLeaveEmployees: countIf('status', 'on-leave'),
                dayShiftEmployees: countIf('shiftType', 'day'),
                nightShiftEmployees: countIf('shiftType', 'night'),
                rotatingShiftEmployees: countIf('shiftType', 'rotating'),
                onCallEmployees: countIf('shiftType', 'on-call'),
              },
            },
          ],
          byDepartment: [
            {
              $group: {
                _id: '$department',
                count: { $sum: 1 },
                activeCount: countIf('status', 'active'),
              },
            },
            { $sort: { count: -1, _id: 1 } },
          ],
        },
      },
    ]);

    // An empty collection produces an empty `totals` facet — every count is then 0.
    const totals = result?.totals?.[0] ?? {};
    const {
      totalEmployees = 0,
      activeEmployees = 0,
      inactiveEmployees = 0,
      onLeaveEmployees = 0,
      dayShiftEmployees = 0,
      nightShiftEmployees = 0,
      rotatingShiftEmployees = 0,
      onCallEmployees = 0,
    } = totals;

    const departmentBreakdown = result?.byDepartment ?? [];

    const statsData = {
      success: true,
      data: {
        totalEmployees,
        activeEmployees,
        inactiveEmployees,
        onLeaveEmployees,
        dayShiftEmployees,
        nightShiftEmployees,
        rotatingShiftEmployees,
        onCallEmployees,
        departmentBreakdown,
      },
      message: 'Shift detail statistics calculated successfully from shift details data',
    };

    return NextResponse.json(statsData, { status: 200 });

  }
}); 