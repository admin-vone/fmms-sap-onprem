"use client"

import { useCallback, useEffect, useState } from "react"
import { Activity, CalendarRange, CheckCircle2, Clock, Gauge, PieChart, Radar, Wrench } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  BandArea,
  DonutBreakdown,
  KpiGauge,
  MetricRadar,
  RankedBar,
  TrendComposed,
} from "@/components/reports/charts/report-charts"
import { ChartFrame, StatTile } from "@/components/reports/charts/chart-primitives"
import { seriesColor } from "@/lib/reports/palette"
import { employeesApi } from "@/lib/employees-api"
import type { EmployeeAnalyticsData } from "@/lib/domain/employee-analytics"
import { toast } from "sonner"

/**
 * The employee analytics tab.
 *
 * Rebuilt onto the Reports module's chart vocabulary, palette and period engine so the two modules
 * answer the same question the same way. What it replaces, and why each mattered:
 *
 *  • The 3m/6m/12m selector DID NOTHING. It re-fetched an endpoint that accepted no range, so the
 *    payload was identical every time. The period is now real, and it is the SAME `Period` the
 *    Reports module uses — see `lib/domain/employee-analytics`.
 *  • Colour came from a local `COLORS` array plus five raw hex literals — Recharts' demo defaults,
 *    including pure `#ff0000` for Safety Inspections, which reads as an alarm rather than a
 *    category. Colour now comes from `lib/reports/palette.ts`, the same import the PRINT engine
 *    uses, so screen and paper cannot drift apart.
 *  • A stacked bar, a labelled pie and a generic area chart answered three different questions with
 *    two shapes. Each chart below is chosen for its question: a gauge reads one bounded rate at a
 *    glance, a composed trend carries per-period and running totals on one axis without implying a
 *    shared scale, a radar makes a four-stream coverage profile comparable as a shape.
 */

const PERIODS = [
  { value: "month", label: "Last 30 days" },
  { value: "quarter", label: "Last quarter" },
  { value: "6months", label: "Last 6 months" },
  { value: "year", label: "Last 12 months" },
] as const

/** Matches the Reports page default. TYJ's newest maintenance record is Nov 2025, so a short
 *  window opens this tab on an empty state for most of their real employees. */
const DEFAULT_PERIOD = "year"

export function EmployeeAnalyticsCharts({ employeeId }: { employeeId: string }) {
  const [analytics, setAnalytics] = useState<EmployeeAnalyticsData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [timeRange, setTimeRange] = useState<string>(DEFAULT_PERIOD)

  const fetchAnalytics = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const response = await employeesApi.getEmployeeAnalytics(employeeId, { timeRange })
      if (response.success) {
        setAnalytics(response.data)
      } else {
        setError(response.message || "Analytics could not be loaded")
        toast.error("Failed to load analytics")
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analytics could not be loaded")
      toast.error("Failed to load analytics")
    } finally {
      setIsLoading(false)
    }
  }, [employeeId, timeRange])

  useEffect(() => {
    fetchAnalytics()
  }, [fetchAnalytics])

  const metrics = analytics?.metrics
  const empty = !isLoading && !error && (metrics?.totalActivities ?? 0) === 0
  const periodLabel = analytics?.period.label ?? ""

  // Every chart's empty branch names the period rather than saying "no data", so a user who picked
  // a quiet window can tell that from a broken feature.
  const emptyHint = periodLabel ? `Nothing recorded between ${periodLabel}.` : undefined

  const activity = analytics?.activity ?? []
  const completion = analytics?.completion ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Performance analytics</h2>
          <p className="text-sm text-muted-foreground">
            {periodLabel ? `Work recorded ${periodLabel}` : "Work recorded across the selected period"}
          </p>
        </div>
        <Select value={timeRange} onValueChange={setTimeRange} disabled={isLoading}>
          <SelectTrigger className="w-[180px]" aria-label="Analytics period">
            <CalendarRange className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PERIODS.map((period) => (
              <SelectItem key={period.value} value={period.value}>
                {period.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-center">
          <p className="text-sm font-medium text-destructive">Analytics could not be loaded</p>
          <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Activity"
          value={metrics?.totalActivities ?? 0}
          hint="Tickets, maintenance, logs, inspections"
          icon={<Activity className="h-3.5 w-3.5" aria-hidden />}
          loading={isLoading}
        />
        <StatTile
          label="Completed"
          value={metrics?.tasksCompleted ?? 0}
          hint="Marked completed, resolved or closed"
          icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden />}
          loading={isLoading}
        />
        <StatTile
          label="Completion rate"
          value={metrics?.completionRate ?? null}
          unit="%"
          hint="Share of this period's work closed out"
          icon={<Gauge className="h-3.5 w-3.5" aria-hidden />}
          loading={isLoading}
          emphasis
        />
        {/*
          Duration is `null` when NO row in the period carries one, and the tile then says
          "Not recorded" rather than printing 0h. An absence of measurement is not a measurement of
          zero — the same correction Reports made to Asset Uptime.
        */}
        <StatTile
          label="Avg. duration"
          value={metrics?.avgDurationHours ?? null}
          unit="h"
          precision={1}
          hint={
            metrics?.durationSamples
              ? `From ${metrics.durationSamples} timed ${metrics.durationSamples === 1 ? "record" : "records"}`
              : "No record carries a duration"
          }
          icon={<Clock className="h-3.5 w-3.5" aria-hidden />}
          loading={isLoading}
        />
      </div>

      <ChartFrame
        title="Activity over time"
        description="Work items per period, with the running total"
        height="lg"
        loading={isLoading}
        empty={empty}
        emptyMessage="No activity in this period"
        {...(emptyHint ? { emptyHint } : {})}
        icon={<Activity className="h-4 w-4 text-muted-foreground" aria-hidden />}
      >
        <TrendComposed
          data={activity}
          barKey="total"
          lineKey="cumulative"
          barName="Work items"
          lineName="Running total"
        />
      </ChartFrame>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartFrame
          title="Completion rate"
          description="Share of each period's work closed out"
          loading={isLoading}
          empty={empty}
          emptyMessage="No activity to rate"
          {...(emptyHint ? { emptyHint } : {})}
          icon={<Gauge className="h-4 w-4 text-muted-foreground" aria-hidden />}
        >
          {/* Buckets with no activity carry `rate: null`, so the line breaks rather than dropping to
              a zero that would read as "completed nothing" instead of "did nothing". */}
          <BandArea data={completion} dataKey="rate" name="Completion rate" />
        </ChartFrame>

        <ChartFrame
          title="Work mix"
          description="Which streams this period's work came from"
          loading={isLoading}
          empty={empty}
          emptyMessage="No work to break down"
          {...(emptyHint ? { emptyHint } : {})}
          icon={<PieChart className="h-4 w-4 text-muted-foreground" aria-hidden />}
        >
          <DonutBreakdown
            data={(analytics?.taskMix ?? []).map((slice, index) => ({
              name: slice.label,
              value: slice.count,
              fill: seriesColor(index),
            }))}
            totalLabel="Work items"
          />
        </ChartFrame>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartFrame
          title="Coverage profile"
          description="Completion rate across all four work streams"
          loading={isLoading}
          empty={empty}
          emptyMessage="No work streams to profile"
          {...(emptyHint ? { emptyHint } : {})}
          icon={<Radar className="h-4 w-4 text-muted-foreground" aria-hidden />}
        >
          <MetricRadar data={analytics?.typeProfile ?? []} nameKey="label" valueKey="rate" />
        </ChartFrame>

        <ChartFrame
          title="Assets worked on"
          description="Ranked by number of work items"
          loading={isLoading}
          empty={empty || (analytics?.assetWorkload.length ?? 0) === 0}
          emptyMessage="No work was linked to an asset"
          emptyHint="Work items only appear here when they name an asset."
          icon={<Wrench className="h-4 w-4 text-muted-foreground" aria-hidden />}
        >
          {/* Ten rows, ranked. The old version rendered EVERY asset as a bordered card with a
              four-column tally inside it — an unbounded list of nested boxes that pushed the rest of
              the tab off-screen for any busy operator. */}
          <RankedBar
            data={(analytics?.assetWorkload ?? []).slice(0, 10).map((asset, index) => ({
              label: asset.assetName,
              value: asset.count,
              fill: seriesColor(index),
            }))}
          />
        </ChartFrame>
      </div>
    </div>
  )
}
