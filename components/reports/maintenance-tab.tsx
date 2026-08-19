"use client"

import { useMemo } from "react"
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, Radar, Wrench } from "lucide-react"
import { ChartFrame, StatTile } from "./charts/chart-primitives"
import { MetricRadar, RankedBar } from "./charts/report-charts"
import { DataTable } from "./data-table"
import type { ReportTabProps } from "./tab-types"

export function MaintenanceTab({ reportData, loading, periodLabel }: ReportTabProps) {
  const m = reportData?.maintenance ?? {}
  const raw: any[] = Array.isArray(m.metrics) ? m.metrics : []

  /**
   * A radar needs axes on ONE scale, and these four are not: MTBF runs in the hundreds of hours
   * while MTTR is single digits, so plotting the raw values draws a spike and three dots. Each axis
   * is normalised to its own sensible ceiling and the real figure is printed beside the label, so the
   * SHAPE is comparable without the numbers being misrepresented.
   */
  const radar = useMemo(() => {
    const ceilingFor = (name: string, value: number) => {
      if (/mttr/i.test(name)) return Math.max(24, value) // a day to repair is the practical worst case
      if (/mtbf/i.test(name)) return Math.max(720, value) // a month between failures
      return 100 // the two percentages
    }
    return raw.map((r) => {
      const value = Number(r.value) || 0
      const label = String(r.name ?? '')
      // MTTR is a cost, not an achievement — invert it so "further out" always means "better".
      const normalised = /mttr/i.test(label)
        ? Math.max(0, 100 - (value / ceilingFor(label, value)) * 100)
        : (value / ceilingFor(label, value)) * 100
      return { label, value: Math.round(normalised * 10) / 10, actual: value }
    })
  }, [raw])

  const metricsRanked = useMemo(
    () => raw.map((r) => ({ label: String(r.name ?? ''), value: Number(r.value) || 0 })),
    [raw],
  )

  const totalWorkOrders = Number(m.totalWorkOrders) || 0
  const completed = Number(m.completedWorkOrders) || 0
  const emptyHint = periodLabel ? `Nothing was recorded between ${periodLabel}.` : undefined

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Work orders" value={totalWorkOrders} icon={<Wrench className="h-3.5 w-3.5" />} loading={loading} emphasis />
        <StatTile
          label="Completed"
          value={completed}
          hint={totalWorkOrders > 0 ? `${Math.round((completed / totalWorkOrders) * 100)}% of the period` : undefined}
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          loading={loading}
        />
        <StatTile label="In progress" value={Number(m.inProgressWorkOrders) || 0} icon={<Clock className="h-3.5 w-3.5" />} loading={loading} />
        <StatTile
          label="Average duration"
          value={Number(m.averageDuration) || 0}
          unit="hrs"
          precision={1}
          hint="Per completed job"
          icon={<Clock className="h-3.5 w-3.5" />}
          loading={loading}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <ChartFrame
          title="Maintenance profile"
          description="Each axis scaled to its own target — further out is better on every axis"
          height="lg"
          loading={loading}
          empty={radar.length < 3}
          emptyMessage="Not enough metrics to plot a profile"
          emptyHint={emptyHint}
          icon={<Radar className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <MetricRadar data={radar} />
        </ChartFrame>

        <ChartFrame
          title="Metrics at their real values"
          description="The same four figures, unnormalised"
          height="lg"
          loading={loading}
          empty={metricsRanked.length === 0}
          emptyMessage="No maintenance metrics for this period"
          emptyHint={emptyHint}
          icon={<Wrench className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <RankedBar data={metricsRanked} />
        </ChartFrame>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <DataTable
          title="Overdue and upcoming"
          description="Most overdue first, then due in the next 14 days"
          loading={loading}
          rows={Array.isArray(m.upcomingSchedules) ? m.upcomingSchedules : []}
          emptyMessage="Nothing overdue, and nothing due in the next 14 days"
          columns={[
            { key: 'title', label: 'Schedule' },
            { key: 'assetName', label: 'Asset' },
            { key: 'frequency', label: 'Frequency' },
            {
              key: 'daysUntil',
              label: 'Due',
              align: 'right',
              format: (v) => {
                const days = Number(v)
                if (!Number.isFinite(days)) return '—'
                // Negative means the due date has passed. "Today" for a schedule three months
                // late would have understated exactly the problem this panel exists to show.
                if (days < 0) {
                  const late = Math.abs(days)
                  return late === 1 ? '1 day late' : `${late} days late`
                }
                return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `in ${days} days`
              },
            },
          ]}
        />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <StatTile
            label="Overdue"
            value={Number(m.overdueSchedules) || 0}
            hint="Schedules past their due date"
            icon={<AlertTriangle className="h-3.5 w-3.5" />}
            loading={loading}
          />
          <StatTile
            label="Due soon"
            value={Number(m.dueSoonSchedules) || 0}
            hint="Next 14 days"
            icon={<CalendarClock className="h-3.5 w-3.5" />}
            loading={loading}
          />
        </div>
      </div>
    </div>
  )
}
