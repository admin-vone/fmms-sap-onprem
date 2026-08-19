import { NextRequest, NextResponse } from "next/server"
import { withAuth } from '@/lib/http/with-auth';
import { connectToDatabase } from "@/lib/mongodb"
import { getUserContext } from "@/lib/auth-helpers"

/**
 * Alerts are DERIVED from live data on every request — there is no notifications collection.
 * Two consequences drive the rules below:
 *
 * 1. The id must be stable across requests, because the user's read/dismissed state is keyed by it.
 *    Severity is part of the id on purpose: a part going from "low" to "out of stock" is genuinely
 *    new information and should resurface rather than stay silently read.
 * 2. The volume is whatever the data says. On real TYJ data that was 37 rows, 19 of them one-per-
 *    asset, so each category is capped and the remainder is rolled into a single summary row —
 *    nothing is hidden, but the list stays scannable.
 */

/** ONE id shape for every category. It used to be built three different ways, and the stock one
 *  embedded the severity twice (`stock-<id>-critical` then `-critical` again in the hook). */
function alertId(category: string, recordId: string, severity: string): string {
  return `${category}:${recordId}:${severity}`
}

/** Per-category cap. Above this the tail becomes one summary row. */
const CATEGORY_CAP = 5

type Alert = {
  type: "critical" | "warning" | "info" | "success"
  title: string
  message: string
  category: string
  actionUrl?: string
  actionLabel?: string
  relatedId: string
  timestamp: Date
}

/**
 * Keep the most severe rows and summarise the rest.
 * Returns the kept rows plus at most one "N more" row carrying the same action.
 */
function capCategory(alerts: Alert[], noun: string, actionUrl: string, actionLabel: string): Alert[] {
  if (alerts.length <= CATEGORY_CAP) return alerts

  const rank = { critical: 0, warning: 1, info: 2, success: 3 } as const
  const sorted = [...alerts].sort((a, b) => rank[a.type] - rank[b.type])
  const kept = sorted.slice(0, CATEGORY_CAP)
  const rest = sorted.slice(CATEGORY_CAP)
  const worst = rest.some((a) => a.type === "critical") ? "critical" : "warning"

  kept.push({
    type: worst,
    title: `${rest.length} more ${noun}`,
    message: `${rest.length} further ${noun} need attention and are not listed individually.`,
    category: alerts[0].category,
    actionUrl,
    actionLabel,
    // The summary is one row per category, and its identity is the overflow count — a changed
    // count is a changed situation, so it correctly reappears as unread.
    relatedId: alertId(alerts[0].category, `overflow-${rest.length}`, worst),
    timestamp: rest[0].timestamp,
  })

  return kept
}

export const GET = withAuth(async ({ request, user }) => {
  {

    // Department scoping: super admins see everything, everyone else only their department
    const deptFilter = user.accessLevel === "super_admin" ? {} : { department: user.department }

    const { db } = await connectToDatabase()

    // Low / out / approaching stock — filter in the DB, not by loading the whole collection.
    // One query covers "at or approaching" (quantity <= minStockLevel * 1.2); classify below.
    const stockParts = await db.collection("parts").find({
      ...deptFilter,
      minStockLevel: { $gt: 0 },
      $expr: { $lte: ["$quantity", { $multiply: ["$minStockLevel", 1.2] }] }
    }).toArray()

    const stockAlerts: Alert[] = stockParts.map(part => {
      // Timestamps come from the ROW, never `new Date()`. Stamping "now" made every alert read as
      // "just now" on every load and made the timestamp sort a no-op — a fabricated field of
      // exactly the kind the Reports rebuild removed.
      const timestamp = part.updatedAt ? new Date(part.updatedAt) : new Date(part.createdAt ?? Date.now())

      if (part.quantity <= part.minStockLevel) {
        const severity = part.quantity === 0 ? "critical" : "warning"
        return {
          type: severity as Alert["type"],
          title: part.quantity === 0 ? "Out of Stock Alert" : "Low Stock Alert",
          message: part.quantity === 0
            ? `${part.name} (Part #${part.partNumber}) is out of stock. Immediate restocking required.`
            : `${part.name} (Part #${part.partNumber}) is low on stock (${part.quantity} units remaining). Minimum threshold: ${part.minStockLevel} units.`,
          category: "stock",
          actionUrl: "/parts",
          actionLabel: "View Parts",
          relatedId: alertId("stock", part._id.toString(), severity),
          timestamp,
        }
      }

      // quantity is above minimum but within 20% of it
      return {
        type: "info" as const,
        title: "Stock Level Notice",
        message: `${part.name} (Part #${part.partNumber}) is approaching minimum stock level (${part.quantity} units remaining). Consider restocking soon.`,
        category: "stock",
        actionUrl: "/parts",
        actionLabel: "View Parts",
        relatedId: alertId("stock", part._id.toString(), "info"),
        timestamp,
      }
    })

    // Check for equipment issues based on actual data structure
    const assets = await db.collection("assets").find({
      ...deptFilter,
      $or: [
        { statusText: { $regex: /out.*of.*service|maintenance.*required|failure|critical|down|offline/i } },
        { outOfOrder: "Yes" },
        { isActive: "No" }
      ]
    }).toArray()

    const equipmentAlerts: Alert[] = assets.map(asset => {
      const isDown = asset.outOfOrder === "Yes" ||
        (asset.statusText && asset.statusText.toLowerCase().includes("failure"))
      const severity = isDown ? "critical" : "warning"

      return {
        type: severity as Alert["type"],
        title: isDown ? "Equipment Issue" : "Equipment Attention Required",
        message: isDown
          ? `${asset.assetName || asset.name} has reported an issue. Check equipment status immediately.`
          : `${asset.assetName || asset.name} requires attention.`,
        category: "equipment",
        actionUrl: `/assets/${asset._id}`,
        actionLabel: "View Equipment",
        relatedId: alertId("equipment", asset._id.toString(), severity),
        timestamp: asset.updatedAt ? new Date(asset.updatedAt) : new Date(asset.createdAt ?? Date.now()),
      }
    })

    // A "Routine Check Recommended" block used to sit here: it fired for any asset whose status text
    // said new/available, capped at an arbitrary 2, and appeared on every login forever because the
    // condition never clears. It is not an alert, it is filler that teaches users to ignore the bell.

    // Check for maintenance records that indicate issues
    const maintenanceRecords = await db.collection("maintenancerecords").find({
      ...deptFilter,
      status: { $in: ["failed", "partially_completed"] }
    }).sort({ createdAt: -1 }).limit(20).toArray()

    const maintenanceAlerts: Alert[] = maintenanceRecords.map(record => ({
      type: (record.status === "failed" ? "critical" : "warning") as Alert["type"],
      title: record.status === "failed" ? "Maintenance Failed" : "Maintenance Issue",
      message: `${record.assetName || 'Asset'} maintenance ${record.status === "failed" ? "failed" : "partially completed"}. Review and reschedule maintenance.`,
      category: "maintenance",
      actionUrl: "/maintenance",
      actionLabel: "View Maintenance",
      relatedId: alertId("maintenance", record._id.toString(), record.status === "failed" ? "critical" : "warning"),
      timestamp: record.completedDate
        ? new Date(record.completedDate)
        : new Date(record.createdAt ?? Date.now()),
    }))

    const criticalAlerts: Alert[] = [
      ...capCategory(stockAlerts, "parts below stock level", "/parts", "View Parts"),
      ...capCategory(equipmentAlerts, "assets needing attention", "/assets", "View Assets"),
      ...capCategory(maintenanceAlerts, "maintenance records", "/maintenance", "View Maintenance"),
    ]

    // Check for high workload - too many open tickets.
    // ⚠️ This queried `in_progress`; the enum is `in-progress` with a HYPHEN
    // (models/Ticket.ts:119), so the underscore matched nothing and every in-progress ticket was
    // silently excluded — measured 26 counted against 30 real.
    const openTicketCount = await db.collection("tickets").countDocuments({
      ...deptFilter,
      status: { $in: ["open", "in-progress"] }
    })

    if (openTicketCount > 10) {
      criticalAlerts.push({
        type: "warning",
        title: "High Workload Alert",
        message: `${openTicketCount} tickets are currently open or in progress. Consider reviewing workload distribution.`,
        category: "workload",
        actionUrl: "/tickets",
        actionLabel: "View Tickets",
        // The count is part of the identity: a changed backlog is a new situation worth resurfacing.
        relatedId: alertId("workload", `open-${openTicketCount}`, "warning"),
        timestamp: new Date(),
      })
    }

    // Sort by severity and date (critical first, then by most recent)
    criticalAlerts.sort((a, b) => {
      if (a.type === "critical" && b.type !== "critical") return -1
      if (b.type === "critical" && a.type !== "critical") return 1
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    })

    return NextResponse.json({
      success: true,
      alerts: criticalAlerts,
      totalCount: criticalAlerts.length,
      criticalCount: criticalAlerts.filter(alert => alert.type === "critical").length,
      warningCount: criticalAlerts.filter(alert => alert.type === "warning").length
    })

  }
});
