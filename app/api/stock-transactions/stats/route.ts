import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { connectToDatabase } from '@/lib/mongodb';
import StockTransaction from '@/models/StockTransaction';
import { CURRENCY_CODE } from '@/lib/currency';

// This route only counts and aggregates — it must NOT declare its own schema.
// Mongoose's model registry is global per process: an inline schema here would win
// registration whenever a cold process serves this route first, and every write through
// the process-wide model would then silently drop the fields it omits.
export const GET = withAuth(async ({ request, user, scope }) => {
  {

    // Connect to MongoDB
    const { db } = await connectToDatabase();

    // Build filter based on user access level
    const filter: any = {};
    Object.assign(filter, scope({}));

    // Get current date for time-based calculations
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);
    const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Run aggregation queries in parallel
    const [
      totalTransactions,
      pendingTransactions,
      completedTransactions,
      monthlyTransactions,
      yearlyTransactions,
      recentTransactions,
      totalValue,
      monthlyValue,
      yearlyValue,
      transactionsByType,
      transactionsByStatus,
      departmentStats
    ] = await Promise.all([
      // Total transactions
      StockTransaction.countDocuments(filter),
      
      // Pending transactions
      StockTransaction.countDocuments({ ...filter, status: 'pending' }),
      
      // Completed transactions
      StockTransaction.countDocuments({ ...filter, status: 'completed' }),
      
      // Monthly transactions
      StockTransaction.countDocuments({
        ...filter,
        createdAt: { $gte: startOfMonth }
      }),
      
      // Yearly transactions
      StockTransaction.countDocuments({
        ...filter,
        createdAt: { $gte: startOfYear }
      }),
      
      // Recent transactions (last 30 days)
      StockTransaction.countDocuments({
        ...filter,
        createdAt: { $gte: last30Days }
      }),
      
      // Total value
      StockTransaction.aggregate([
        { $match: filter },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } }
      ]),
      
      // Monthly value
      StockTransaction.aggregate([
        { $match: { ...filter, createdAt: { $gte: startOfMonth } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } }
      ]),
      
      // Yearly value
      StockTransaction.aggregate([
        { $match: { ...filter, createdAt: { $gte: startOfYear } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } }
      ]),
      
      // Transactions by type
      StockTransaction.aggregate([
        { $match: filter },
        { $group: { _id: '$transactionType', count: { $sum: 1 }, value: { $sum: '$totalAmount' } } }
      ]),
      
      // Transactions by status
      StockTransaction.aggregate([
        { $match: filter },
        { $group: { _id: '$status', count: { $sum: 1 }, value: { $sum: '$totalAmount' } } }
      ]),
      
      // Department statistics (only for super admins)
      user.accessLevel === 'super_admin' ? StockTransaction.aggregate([
        { $group: { _id: '$department', count: { $sum: 1 }, value: { $sum: '$totalAmount' } } }
      ]) : []
    ]);

    // Process aggregation results
    const stats = {
      overview: {
        total: totalTransactions,
        pending: pendingTransactions,
        completed: completedTransactions,
        monthly: monthlyTransactions,
        yearly: yearlyTransactions,
        recent: recentTransactions
      },
      financial: {
        totalValue: totalValue[0]?.total || 0,
        monthlyValue: monthlyValue[0]?.total || 0,
        yearlyValue: yearlyValue[0]?.total || 0,
        currency: CURRENCY_CODE
      },
      byType: transactionsByType.reduce((acc, item) => {
        acc[item._id] = {
          count: item.count,
          value: item.value || 0
        };
        return acc;
      }, {} as Record<string, { count: number; value: number }>),
      byStatus: transactionsByStatus.reduce((acc, item) => {
        acc[item._id] = {
          count: item.count,
          value: item.value || 0
        };
        return acc;
      }, {} as Record<string, { count: number; value: number }>),
      ...(user.accessLevel === 'super_admin' && {
        byDepartment: departmentStats.reduce((acc, item) => {
          acc[item._id] = {
            count: item.count,
            value: item.value || 0
          };
          return acc;
        }, {} as Record<string, { count: number; value: number }>)
      })
    };

    return NextResponse.json({
      success: true,
      data: stats,
      message: 'Stock transaction statistics retrieved successfully'
    });

  }
});
