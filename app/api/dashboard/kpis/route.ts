import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { connectToDatabase } from '@/lib/mongodb';
import type { KpiMetrics } from '@/types/dashboard';

/**
 * GET /api/dashboard/kpis
 *
 * Returns three industry-standard CMMS KPIs computed against real MongoDB data:
 *   1. Machine Uptime (%) – based on Asset & Ticket downtime hours
 *   2. Cost Savings ($)  – based on MaintenanceRecord part/labour costs
 *   3. Work Order Efficiency (%) – based on on-time completion rate of Tickets
 *
 * All values include a 6-month historical array for chart rendering.
 */
export const GET = withAuth(async ({ request, user, scope }) => {
  {

    const { db } = await connectToDatabase();

    // Department filter – super admins see all, others see their own dept only
    const deptFilter: Record<string, unknown> =
      scope({});

    const [uptime, costSavings, efficiency] = await Promise.all([
      computeMachineUptime(db, deptFilter),
      computeCostSavings(db, deptFilter),
      computeEfficiency(db, deptFilter),
    ]);

    const kpis: KpiMetrics = { uptime, costSavings, efficiency };

    return NextResponse.json({ success: true, data: kpis });
  }
});

// ---------------------------------------------------------------------------
// Helper: generate the last N months as { year, month } for aggregation
// ---------------------------------------------------------------------------
function getLastNMonths(n: number): { year: number; month: number }[] {
  const months: { year: number; month: number }[] = [];
  const now = new Date();

  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }

  return months;
}

// ---------------------------------------------------------------------------
// KPI 1 – Machine Uptime %
//
// Formula: ((totalOpHours - downtimeHours) / totalOpHours) * 100
//
// totalOpHours  = count(active assets) * productionHoursDaily * daysInMonth
// downtimeHours = sum(actualHours) of tickets where category is breakdown/repair
//
// Trend: 6-month series so the chart can display a timeline.
// ---------------------------------------------------------------------------
async function computeMachineUptime(db: any, deptFilter: Record<string, unknown>) {
  const MONTHS = 6;
  const months = getLastNMonths(MONTHS);

  // Active, non-deleted assets with a productionHoursDaily value
  const assets = await db
    .collection('assets')
    .find({
      ...deptFilter,
      isActive: 'Yes',
      deleted: 'No',
    })
    .project({ productionHoursDaily: 1 })
    .toArray();

  const totalProductionHoursPerDay = assets.reduce(
    (sum: number, a: any) => {
      const hours = Number(a.productionHoursDaily);
      // If 0, null, undefined, or NaN, default to 8 hours
      return sum + (hours > 0 ? hours : 8);
    },
    0
  );

  // Breakdown / reactive ticket categories
  const breakdownCategories = ['Breakdown', 'Repair', 'Reactive', 'Emergency', 'Corrective'];

  // Aggregate downtime hours per month from Tickets
  const downtimePipeline = [
    {
      $match: {
        ...deptFilter,
        category: { $in: breakdownCategories },
        actualHours: { $gt: 0 },
        createdAt: {
          $gte: new Date(months[0].year, months[0].month - 1, 1),
        },
      },
    },
    {
      $group: {
        _id: {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' },
        },
        totalDowntimeHours: { $sum: '$actualHours' },
      },
    },
  ];

  const downtimeData: { _id: { year: number; month: number }; totalDowntimeHours: number }[] =
    await db.collection('tickets').aggregate(downtimePipeline).toArray();

  const downtimeByMonth = new Map(
    downtimeData.map((d) => [`${d._id.year}-${d._id.month}`, d.totalDowntimeHours])
  );

  const chartData = months.map(({ year, month }) => {
    const daysInMonth = new Date(year, month, 0).getDate();
    const totalHours = totalProductionHoursPerDay * daysInMonth;
    const downtime = downtimeByMonth.get(`${year}-${month}`) ?? 0;
    const uptime = totalHours > 0 ? Math.min(100, ((totalHours - downtime) / totalHours) * 100) : 0;
    return Math.round(uptime * 10) / 10;
  });

  const currentUptime = chartData[chartData.length - 1] ?? 0;
  const previousUptime = chartData[chartData.length - 2] ?? 0;
  const changePercent = previousUptime > 0
    ? ((currentUptime - previousUptime) / previousUptime) * 100
    : 0;

  return {
    currentValue: currentUptime,
    changePercent: Math.round(changePercent * 10) / 10,
    unit: '%',
    chartData, // 6-element array
    months: months.map(({ year, month }) =>
      new Date(year, month - 1).toLocaleString('default', { month: 'short' })
    ),
  };
}

// ---------------------------------------------------------------------------
// KPI 2 – Maintenance Cost Savings
//
// We track total monthly maintenance spend (parts consumed + estimated labour)
// and report month-over-month savings vs the previous month.
//
// partsSpend = sum of (parts.unitPrice * partsConsumedCount) per MaintenanceRecord
// labourSpend= actualDuration (hrs) * assumed hourly rate ($25/hr default)
//
// Trend: 6-month series of total spend. The chart shows the downward (saving) trend.
// ---------------------------------------------------------------------------
const LABOUR_RATE_PER_HOUR = 25; // SGD – can be made configurable per org

async function computeCostSavings(db: any, deptFilter: Record<string, unknown>) {
  const MONTHS = 6;
  const months = getLastNMonths(MONTHS);
  const startDate = new Date(months[0].year, months[0].month - 1, 1);

  // Aggregate maintenance costs per month
  const costPipeline = [
    {
      $match: {
        ...deptFilter,
        // Use updatedAt as fallback if completedDate is missing
        $or: [
          { completedDate: { $gte: startDate } },
          { updatedAt: { $gte: startDate }, completedDate: { $exists: false } }
        ],
        status: { $in: ['completed', 'partially_completed', 'verified'] },
      },
    },
    {
      $addFields: {
        // Use completedDate if it exists, otherwise use updatedAt
        effectiveCompletedDate: { $ifNull: ['$completedDate', '$updatedAt'] },
      }
    },
    {
      $lookup: {
        from: 'parts',
        localField: 'partsStatus.partId',
        foreignField: '_id',
        as: 'partDetails',
      },
    },
    {
      $addFields: {
        // Labour cost based on actual duration in hours
        labourCost: {
          $multiply: ['$actualDuration', LABOUR_RATE_PER_HOUR],
        },
        // Parts cost: for each part record, replaced=true means a part was consumed
        partsCost: {
          $reduce: {
            input: '$partsStatus',
            initialValue: 0,
            in: {
              $cond: {
                if: '$$this.replaced',
                then: {
                  $add: [
                    '$$value',
                    // Try to find unit price from the joined parts collection
                    {
                      $ifNull: [
                        {
                          $reduce: {
                            input: '$partDetails',
                            initialValue: 0,
                            in: {
                              $cond: {
                                if: { $eq: ['$$this2._id', { $toObjectId: '$$this.partId' }] },
                                then: { $add: ['$$value2', '$$this2.unitPrice'] },
                                else: '$$value2',
                              },
                            },
                          },
                        },
                        0,
                      ],
                    },
                  ],
                },
                else: '$$value',
              },
            },
          },
        },
      },
    },
    {
      $group: {
        _id: {
          year: { $year: '$effectiveCompletedDate' },
          month: { $month: '$effectiveCompletedDate' },
        },
        totalLabourCost: { $sum: '$labourCost' },
        totalPartsCost: { $sum: '$partsCost' },
        totalRecords: { $sum: 1 },
      },
    },
  ];

  let costData: { _id: { year: number; month: number }; totalLabourCost: number; totalPartsCost: number }[] = [];
  try {
    costData = await db.collection('maintenancerecords').aggregate(costPipeline).toArray();
  } catch (e) {
    // Fallback to simple aggregation if $lookup fails across dbs
    const simplePipeline = [
      {
        $match: {
          ...deptFilter,
          completedDate: { $gte: startDate },
          status: { $in: ['completed', 'partially_completed'] },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: { $ifNull: ['$completedDate', '$updatedAt'] } },
            month: { $month: { $ifNull: ['$completedDate', '$updatedAt'] } },
          },
          totalLabourCost: {
            $sum: { $multiply: ['$actualDuration', LABOUR_RATE_PER_HOUR] },
          },
          totalPartsCost: { $sum: 0 }, // no unit prices without lookup
        },
      },
    ];
    costData = await db.collection('maintenancerecords').aggregate(simplePipeline).toArray();
  }

  const costByMonth = new Map(
    costData.map((d) => [
      `${d._id.year}-${d._id.month}`,
      (d.totalLabourCost ?? 0) + (d.totalPartsCost ?? 0),
    ])
  );

  const chartData = months.map(({ year, month }) => {
    const cost = costByMonth.get(`${year}-${month}`) ?? 0;
    return Math.round(cost * 100) / 100;
  });

  // Find the peak (baseline) and compute total savings vs that peak
  const peakCost = Math.max(...chartData, 1);
  const currentCost = chartData[chartData.length - 1] ?? 0;
  const savedAmount = Math.max(0, peakCost - currentCost);
  const changePercent = peakCost > 0 ? (savedAmount / peakCost) * 100 : 0;

  return {
    currentValue: Math.round(savedAmount * 100) / 100,
    changePercent: Math.round(changePercent * 10) / 10,
    unit: '$',
    // Chart shows the monthly spend – downward trend = savings
    chartData,
    months: months.map(({ year, month }) =>
      new Date(year, month - 1).toLocaleString('default', { month: 'short' })
    ),
  };
}

// ---------------------------------------------------------------------------
// KPI 3 – Work Order Efficiency %
//
// Formula: (Tickets completed on or before dueDate / Total completed Tickets) * 100
//
// Trend: 6-month series.
// ---------------------------------------------------------------------------
async function computeEfficiency(db: any, deptFilter: Record<string, unknown>) {
  const MONTHS = 6;
  const months = getLastNMonths(MONTHS);
  const startDate = new Date(months[0].year, months[0].month - 1, 1);

  const pipeline = [
    {
      $match: {
        ...deptFilter,
        status: { $in: ['completed', 'verified'] },
        // Use updatedAt as fallback if completedDate is missing
        $or: [
          { completedDate: { $gte: startDate } },
          { updatedAt: { $gte: startDate }, completedDate: { $exists: false } }
        ],
      },
    },
    {
      $addFields: {
        // Use completedDate if it exists, otherwise use updatedAt
        effectiveCompletedDate: { $ifNull: ['$completedDate', '$updatedAt'] },
      }
    },
    {
      $group: {
        _id: {
          year: { $year: '$effectiveCompletedDate' },
          month: { $month: '$effectiveCompletedDate' },
        },
        total: { $sum: 1 },
        onTime: {
          $sum: {
            $cond: [
              // on time if no dueDate or effectiveCompletedDate <= dueDate
              {
                $or: [
                  { $eq: ['$dueDate', null] },
                  { $eq: [{ $ifNull: ['$dueDate', null] }, null] },
                  { $lte: ['$effectiveCompletedDate', '$dueDate'] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ];

  const effData: { _id: { year: number; month: number }; total: number; onTime: number }[] =
    await db.collection('tickets').aggregate(pipeline).toArray();

  const effByMonth = new Map(
    effData.map((d) => [
      `${d._id.year}-${d._id.month}`,
      d.total > 0 ? (d.onTime / d.total) * 100 : 0,
    ])
  );

  const chartData = months.map(({ year, month }) => {
    const pct = effByMonth.get(`${year}-${month}`) ?? 0;
    return Math.round(pct * 10) / 10;
  });

  const currentEff = chartData[chartData.length - 1] ?? 0;
  const previousEff = chartData[chartData.length - 2] ?? 0;
  const changePercent = previousEff > 0
    ? ((currentEff - previousEff) / previousEff) * 100
    : 0;

  return {
    currentValue: currentEff,
    changePercent: Math.round(changePercent * 10) / 10,
    unit: '%',
    chartData,
    months: months.map(({ year, month }) =>
      new Date(year, month - 1).toLocaleString('default', { month: 'short' })
    ),
  };
}
