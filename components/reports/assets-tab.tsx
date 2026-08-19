"use client"

import { useMemo } from "react"
import { AlertTriangle, Boxes, Gauge, ShieldCheck } from "lucide-react"
import { ChartFrame, StatTile } from "./charts/chart-primitives"
import { CategoryTreemap, DonutBreakdown, KpiGauge, RankedBar } from "./charts/report-charts"
import { conditionColor } from "@/lib/reports/palette"
import { DataTable } from "./data-table"
import type { ReportTabProps } from "./tab-types"

export function AssetsTab({ reportData, loading, periodLabel }: ReportTabProps) {
  const a = reportData?.assets ?? {}

  const condition = useMemo(
    () =>
      (Array.isArray(a.performance) ? a.performance : []).map((r: any) => ({
        name: String(r.name ?? ''),
        value: Number(r.value) || 0,
        // Condition means something, so it maps to a semantic colour, never a rotating palette slot.
        fill: conditionColor(String(r.name ?? '')),
      })),
    [a.performance],
  )

  // Rectangle size is the fleet count; colour is that category's uptime — two variables, one mark.
  const byCategory = useMemo(
    () =>
      (Array.isArray(a.categoryUptime) ? a.categoryUptime : []).map((r: any) => {
        const uptime = Number(r.uptime) || 0
        return {
          name: String(r.category ?? ''),
          value: Number(r.count) || 0,
          share: Math.round(uptime),
          fill: conditionColor(uptime >= 95 ? 'excellent' : uptime >= 80 ? 'good' : uptime >= 60 ? 'fair' : 'poor'),
        }
      }),
    [a.categoryUptime],
  )

  const uptimeRanked = useMemo(
    () =>
      (Array.isArray(a.categoryUptime) ? a.categoryUptime : [])
        .map((r: any) => {
          const value = Number(r.uptime) || 0
          return {
            label: String(r.category ?? ''),
            value,
            fill: conditionColor(value >= 95 ? 'excellent' : value >= 80 ? 'good' : value >= 60 ? 'fair' : 'poor'),
          }
        })
        .sort((x: any, y: any) => y.value - x.value),
    [a.categoryUptime],
  )

  const total = Number(a.totalAssets) || 0
  const active = Number(a.activeAssets) || 0
  const operationalPct = total > 0 ? Math.round((active / total) * 1000) / 10 : 0
  const emptyHint = periodLabel ? `Nothing was recorded between ${periodLabel}.` : undefined

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Total assets" value={total} icon={<Boxes className="h-3.5 w-3.5" />} loading={loading} emphasis />
        <StatTile label="Operational" value={active} hint="In service right now" icon={<ShieldCheck className="h-3.5 w-3.5" />} loading={loading} />
        <StatTile label="Under maintenance" value={Number(a.underMaintenance) || 0} icon={<AlertTriangle className="h-3.5 w-3.5" />} loading={loading} />
        <StatTile label="Categories" value={byCategory.length} hint="Distinct asset types" icon={<Boxes className="h-3.5 w-3.5" />} loading={loading} />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <ChartFrame
          title="Fleet operational"
          description="Share of assets in service now"
          height="sm"
          loading={loading}
          empty={total === 0}
          emptyMessage="No assets recorded"
          icon={<Gauge className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <KpiGauge value={operationalPct} />
        </ChartFrame>

        <ChartFrame
          title="Condition profile"
          description="How the fleet is holding up"
          height="sm"
          loading={loading}
          empty={condition.length === 0}
          emptyMessage="No condition data recorded"
          emptyHint={emptyHint}
          className="lg:col-span-2"
          icon={<ShieldCheck className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <DonutBreakdown data={condition} totalLabel="assets" />
        </ChartFrame>
      </div>

      <ChartFrame
        title="Fleet by category"
        description="Rectangle size is the asset count; colour is that category's uptime"
        height="lg"
        loading={loading}
        empty={byCategory.length === 0}
        emptyMessage="No asset categories recorded"
        emptyHint={emptyHint}
        icon={<Boxes className="h-3.5 w-3.5 text-muted-foreground" />}
      >
        <CategoryTreemap data={byCategory} />
      </ChartFrame>

      <div className="grid gap-3 lg:grid-cols-2">
        <ChartFrame
          title="Uptime by category"
          description="Ranked best to worst"
          loading={loading}
          empty={uptimeRanked.length === 0}
          emptyMessage="No uptime data recorded"
          emptyHint={emptyHint}
          icon={<Gauge className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <RankedBar data={uptimeRanked} valueSuffix="%" />
        </ChartFrame>

        <DataTable
          title="Assets needing attention"
          description="Poor or critical condition, or offline"
          loading={loading}
          rows={Array.isArray(a.criticalAssets) ? a.criticalAssets : []}
          emptyMessage="No assets are flagged — the fleet is healthy"
          columns={[
            { key: 'name', label: 'Asset' },
            { key: 'location', label: 'Location' },
            { key: 'condition', label: 'Condition', tone: (v) => conditionColor(String(v)) },
            {
              key: 'daysSinceLastMaintenance',
              label: 'Days since service',
              align: 'right',
              format: (v) => (v === null || v === undefined ? 'Never serviced' : `${Number(v).toLocaleString()}`),
            },
          ]}
        />
      </div>
    </div>
  )
}
