/**
 * Pure report analytics — records in, chart data out. Lifted VERBATIM out of
 * app/api/reports/route.ts, which was 1,252 lines with exactly ONE export (GET), so none of
 * this — MTBF, uptime, completion rate, cost trend — could be imported or tested by anything.
 * No I/O, no next/server, no Mongoose: this layer imports nothing from the app.
 */

import type { Period } from './periods'
import { withinPeriod } from './periods'
import { generateVolumeTrend } from './charts'
import { getCategoryColor } from './colors'

// Parts are a present-tense inventory — a part row carries its CURRENT quantity, not a history — so
// the parts-based reports below take a period only to keep one signature across this layer.
export function generateInventoryReport(partsData: any, _period: Period) {
  const parts = partsData.parts || [];

  // Inventory distribution by category (quantity-weighted)
  const categoryDistribution = parts.reduce((acc: any, part: any) => {
    const category = part.category || 'Uncategorized';
    acc[category] = (acc[category] || 0) + (part.quantity || 0);
    return acc;
  }, {});

  const inventoryData = Object.entries(categoryDistribution).map(([category, quantity]) => ({
    category,
    value: quantity as number,
    fill: getCategoryColor(category)
  }));

  // Financial totals
  const totalValue = parts.reduce((sum: number, part: any) => sum + (part.totalValue || 0), 0);
  const totalItems = parts.reduce((sum: number, part: any) => sum + (part.quantity || 0), 0);

  // Low stock = quantity at or below minStockLevel
  const lowStockParts = parts.filter((p: any) =>
    p.stockStatus === 'low_stock' ||
    (p.quantity !== undefined && p.minStockLevel !== undefined && p.quantity <= p.minStockLevel)
  );

  // Issue 4 Fix: Real critical items list (zero or below-minimum stock)
  const criticalItems = lowStockParts
    .sort((a: any, b: any) => (a.quantity || 0) - (b.quantity || 0))
    .slice(0, 8)
    .map((p: any) => ({
      id: p.id || p._id?.toString() || '',
      name: p.name || 'Unknown Item',
      sku: p.sku || p.partNumber || 'N/A',
      currentStock: p.quantity || 0,
      minStock: p.minStockLevel || 0,
      severity: (p.quantity || 0) === 0 ? 'critical' : 'low'
    }));

  // Turnover rate: totalConsumed / avg inventory value
  const totalConsumed = parts.reduce((sum: number, p: any) => sum + (p.totalConsumed || 0), 0);
  const avgInventoryValue = totalValue / Math.max(parts.length, 1);
  const turnoverRate = avgInventoryValue > 0
    ? Math.round((totalConsumed / avgInventoryValue) * 10) / 10
    : 0;

  return {
    distribution: inventoryData,
    totalValue: Math.round(totalValue),
    totalItems,
    totalParts: parts.length,
    lowStockItems: lowStockParts.length,
    criticalItems,
    turnoverRate
  };
}
export function generatePartsReport(partsData: any, transactionsData: any, period: Period) {
  const parts = partsData?.parts || [];
  const transactions = withinPeriod(transactionsData?.transactions || [], period);

  // Calculate parts metrics
  const totalParts = parts.length;
  const totalValue = parts.reduce((sum: number, part: any) => sum + (part.totalValue || 0), 0);
  const lowStockCount = parts.filter((part: any) => 
    part.quantity <= (part.minStockLevel || 0)
  ).length;

  // Calculate turnover rate
  const totalConsumed = parts.reduce((sum: number, part: any) => sum + (part.totalConsumed || 0), 0);
  const averageValue = totalValue / Math.max(totalParts, 1);
  const turnoverRate = totalConsumed / Math.max(averageValue, 1);

  // Parts by category
  const categoryCount = parts.reduce((acc: any, part: any) => {
    const category = part.category || 'Uncategorized';
    acc[category] = (acc[category] || 0) + 1;
    return acc;
  }, {});

  const byCategory = Object.entries(categoryCount).map(([category, count]) => {
    const percentage = Math.round((count as number / totalParts) * 100);
    return { category, count: count as number, percentage };
  }).sort((a, b) => b.count - a.count);

  // Stock trend over time.
  //
  // This used to SIMULATE six months of history: it took the CURRENT part count and added a sine
  // wave to it (`Math.sin(index * 0.5) * 50`), then charted the result on the Parts tab as a real
  // stock trend. The months it drew never happened.
  //
  // A truthful trend cannot be computed from `parts` alone — a part row carries only its present
  // quantity, not its history. The data exists in the `inventory_history` collection, but wiring it
  // in means a new query and a new argument to this function, which is a change of scope rather than
  // the removal of a fabrication. Until then this is empty, and the Parts tab renders its empty
  // state (`app/reports/page.tsx:1144` already branches on `length > 0`).
  const stockTrend: Array<{ month: string; totalStock: number; lowStockItems: number }> = [];

  // Critical parts (low stock items)
  const criticalParts = parts
    .filter((part: any) => part.quantity <= (part.minStockLevel || 0))
    .map((part: any) => ({
      partName: part.name || 'Unknown Part',
      partNumber: part.partNumber || 'N/A',
      currentStock: part.quantity || 0,
      minStock: part.minStockLevel || 0
    }))
    .slice(0, 10); // Top 10 critical parts

  return {
    totalParts,
    totalValue: Math.round(totalValue),
    lowStockCount,
    turnoverRate: Math.round(turnoverRate * 10) / 10,
    byCategory,
    stockTrend,
    criticalParts
  };
}
export function generateTransactionsReport(transactionsData: any, _partsData: any, period: Period) {
  const transactions: any[] = withinPeriod(transactionsData?.transactions || [], period);

  // Calculate transaction metrics
  const totalTransactions = transactions.length;
  const totalValue = transactions.reduce((sum: number, txn: any) => sum + (txn.totalAmount || 0), 0);
  
  const completedCount = transactions.filter((txn: any) => txn.status === 'completed').length;
  const pendingCount = transactions.filter((txn: any) => txn.status === 'pending').length;

  // Volume follows the SELECTED period, not a hardcoded six months. The old version always drew six
  // calendar months whatever range the user picked, and its month-end boundary used day 0 of the
  // next month at 00:00 — so anything logged during the last day of a month fell into no bucket.
  const volumeTrend = generateVolumeTrend(transactions, period);

  // Transaction types
  const typeCount = transactions.reduce((acc: any, txn: any) => {
    const type = txn.transactionType || 'Other';
    acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});

  const byType = Object.entries(typeCount).map(([type, count]) => {
    const percentage = Math.round((count as number / totalTransactions) * 100);
    const capitalizedType = type.charAt(0).toUpperCase() + type.slice(1);
    return { type: capitalizedType, count: count as number, percentage };
  }).sort((a, b) => b.count - a.count);

  // Recent transactions
  const recent = transactions
    .sort((a: any, b: any) => new Date(b.transactionDate || b.createdAt).getTime() - new Date(a.transactionDate || a.createdAt).getTime())
    .slice(0, 5)
    .map((txn: any) => ({
      transactionNumber: txn.transactionNumber || 'N/A',
      description: txn.description || 'No description',
      type: txn.transactionType || 'other',
      amount: txn.totalAmount || 0,
      date: new Date(txn.transactionDate || txn.createdAt).toLocaleDateString()
    }));

  return {
    totalTransactions,
    totalValue: Math.round(totalValue),
    completedCount,
    pendingCount,
    volumeTrend,
    byType,
    recent
  };
}
