"use client"

import { useMemo } from "react"
import { Activity, CalendarRange, CheckCircle2, DollarSign, Gauge, Layers, Wrench } from "lucide-react"
import { ChartFrame, StatTile } from "./charts/chart-primitives"
import { ActivityHeatmap } from "./charts/activity-heatmap"
import { BandArea, KpiGauge, ProportionBar, RankedBar, ThresholdBar, TrendComposed } from "./charts/report-charts"
import { statusColor } from "@/lib/reports/palette"
import type { ReportTabProps } from "./tab-types"

/**
 * Overview.
 *
 * The previous version showed maintenance cost, completion rate and asset uptime in a card row, then
 * showed the SAME three figures again in a summary grid below, then showed the maintenance-type split
 * a third time as "Recent Activity Summary" with invented prose ("Scheduled maintenance completed").
 * Each figure now appears once, and the space that bought pays for the two charts that were missing:
 * the day-level activity grid and the work-order lifecycle.
 */
export function OverviewTab({ reportData, loading, periodLabel }: ReportTabProps) {
  const o = reportData?.overview ?? {}
  const c = reportData?.charts ?? {}

  const costTrend = useMemo(() => {
    const rows: any[] = Array.isArray(c.costTrend) ? c.costTrend : []
    let running = 0
    return rows.map((r) => {
      running += Number(r.cost) || 0
      return { label: String(r.month ?? ''), cost: Number(r.cost) || 0, cumulative: running }
    })
  }, [c.costTrend])

  const completion = useMemo(
    () =>
      (Array.isArray(c.completionRate) ? c.completionRate : []).map((r: any) => ({
        label: String(r.week ?? ''),
        rate: Number(r.rate) || 0,
        completed: Number(r.completed) || 0,
        total: Number(r.total) || 0,
      })),
    [c.completionRate],
  )

  const uptime = useMemo(
    () =>
      (Array.isArray(c.uptime) ? c.uptime : []).map((r: any) => ({
        label: String(r.day ?? ''),
        uptime: Number(r.uptime) || 0,
      })),
    [c.uptime],
  )

  const types = useMemo(
    () =>
      (Array.isArray(c.maintenanceTypes) ? c.maintenanceTypes : []).map((r: any) => ({
        name: String(r.name ?? ''),
        value: Number(r.value) || 0,
        fill: r.fill,
      })),
    [c.maintenanceTypes],
  )

  const statuses = useMemo(
    () =>
      (Array.isArray(c.workOrderStatus) ? c.workOrderStatus : []).map((r: any) => ({
        label: String(r.status ?? ''),
        value: Number(r.count) || 0,
        fill: statusColor(String(r.status ?? '')),
      })),
    [c.workOrderStatus],
  )

  const activity = Array.isArray(c.activity) ? c.activity : []
  // Availability is computed from `actualDuration`; with none recorded the formula returns a perfect
  // score from an absence of data. Both the gauge and the trend refuse to show a number in that case.
  const downtimeTracked = o.downtimeTracked !== false
  const noAvailability = Number(o.totalAssets) === 0 || !downtimeTracked
  const availabilityEmptyMessage =
    Number(o.totalAssets) === 0 ? 'No assets recorded' : 'Downtime not recorded'
  const availabilityEmptyHint =
    Number(o.totalAssets) === 0
      ? 'Availability cannot be computed without a fleet.'
      : 'No maintenance record in this period carries an actual duration, so there is no downtime to measure against.'
  const workOrders = Number(o.totalWorkOrders ?? (Number(o.totalTickets) || 0) + (Number(o.totalMaintenanceRecords) || 0))
  const emptyHint = periodLabel ? `Nothing was recorded between ${periodLabel}.` : undefined

  return (
    <div className="space-y-4">
      {/* One figure each — no metric appears twice on this page any more. */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Maintenance cost"
          value={Number(o.maintenanceCosts) || 0}
          unit="SGD"
          hint="Parts plus labour"
          icon={<DollarSign className="h-3.5 w-3.5" />}
          loading={loading}
          emphasis
        />
        <StatTile
          label="Work orders"
          value={workOrders}
          hint={`${Number(o.completedWorkOrders) || 0} completed`}
          icon={<Wrench className="h-3.5 w-3.5" />}
          loading={loading}
        />
        <StatTile
          label="Assets"
          value={Number(o.totalAssets) || 0}
          hint={`${Number(o.operationalAssets) || 0} operational now`}
          icon={<Layers className="h-3.5 w-3.5" />}
          loading={loading}
        />
        <StatTile
          label="Tickets raised"
          value={Number(o.totalTickets) || 0}
          hint="In the selected period"
          icon={<Activity className="h-3.5 w-3.5" />}
          loading={loading}
        />
      </div>

      {/*
        Three questions, three marks — deliberately not one mark repeated.

        Completion is "how far along", so it keeps the arc. Availability is "are we at target", which
        an arc cannot express without spending the caption on it, so it reads as a bullet graph
        against a 95% rule. The mix is a composition that in this data is usually ONE category
        (every record raised from a schedule), which a donut renders as a featureless full ring.

        Before this the first two cards were the same 220° arc in the same semantic green, side by
        side, and the third spent its right-hand third on a one-item legend.
      */}
      <div className="grid gap-3 lg:grid-cols-3">
        <ChartFrame
          title="Work order completion"
          description="Share closed in the period"
          height="sm"
          loading={loading}
          empty={workOrders === 0}
          emptyMessage="No work orders in this period"
          emptyHint={emptyHint}
          icon={<CheckCircle2 className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <KpiGauge value={Number(o.completionRate) || 0} />
        </ChartFrame>

        <ChartFrame
          title="Asset availability"
          description="Fleet hours not lost to maintenance"
          height="sm"
          loading={loading}
          empty={noAvailability}
          emptyMessage={availabilityEmptyMessage}
          emptyHint={availabilityEmptyHint}
          icon={<Gauge className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <ThresholdBar value={Number(o.assetUptime) || 0} target={95} />
        </ChartFrame>

        <ChartFrame
          title="Maintenance mix"
          description="Preventive against corrective"
          height="sm"
          loading={loading}
          empty={types.length === 0}
          emptyMessage="No maintenance records in this period"
          emptyHint={emptyHint}
          icon={<Wrench className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <ProportionBar data={types} totalLabel="records" />
        </ChartFrame>
      </div>

      {/* The only chart in the module that shows a single day. */}
      <ChartFrame
        title="Work order activity"
        description="One cell per day — darker means busier"
        height="auto"
        loading={loading}
        empty={activity.length === 0}
        emptyMessage="No activity recorded in this period"
        emptyHint={emptyHint}
        icon={<CalendarRange className="h-3.5 w-3.5 text-muted-foreground" />}
      >
        <ActivityHeatmap data={activity} />
      </ChartFrame>

      <div className="grid gap-3 lg:grid-cols-2">
        <ChartFrame
          title="Maintenance cost"
          description="Per period, with the running total"
          loading={loading}
          empty={costTrend.length === 0}
          emptyMessage="No cost recorded in this period"
          emptyHint={emptyHint}
          icon={<DollarSign className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <TrendComposed
            data={costTrend}
            barKey="cost"
            barName="Cost"
            lineKey="cumulative"
            lineName="Running total"
            valuePrefix="S$"
          />
        </ChartFrame>

        <ChartFrame
          title="Asset availability trend"
          description="Axis starts below the lowest value so real variation is visible"
          loading={loading}
          empty={uptime.length === 0 || noAvailability}
          emptyMessage={uptime.length === 0 ? 'No availability data in this period' : availabilityEmptyMessage}
          emptyHint={uptime.length === 0 ? emptyHint : availabilityEmptyHint}
          icon={<Gauge className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <BandArea data={uptime} dataKey="uptime" name="Availability" />
        </ChartFrame>

        <ChartFrame
          title="Completion rate"
          description="Closed against raised, per period"
          loading={loading}
          empty={completion.length === 0}
          emptyMessage="No work orders in this period"
          emptyHint={emptyHint}
          icon={<CheckCircle2 className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <TrendComposed data={completion} barKey="rate" barName="Completion rate" />
        </ChartFrame>

        <ChartFrame
          title="Work order status"
          description="Where the period's work actually sits"
          loading={loading}
          empty={statuses.length === 0}
          emptyMessage="No work orders in this period"
          emptyHint={emptyHint}
          icon={<Layers className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <RankedBar data={statuses} />
        </ChartFrame>
      </div>
    </div>
  )
}
