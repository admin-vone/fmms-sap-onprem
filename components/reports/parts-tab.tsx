"use client"

import { useMemo } from "react"
import { AlertTriangle, DollarSign, Layers, Package, Repeat } from "lucide-react"
import { ChartFrame, StatTile } from "./charts/chart-primitives"
import { CategoryTreemap, RankedBar, TrendComposed } from "./charts/report-charts"
import { REPORT_SEMANTIC } from "@/lib/reports/palette"
import { DataTable } from "./data-table"
import type { ReportTabProps } from "./tab-types"

export function PartsTab({ reportData, loading, periodLabel }: ReportTabProps) {
  const p = reportData?.parts ?? {}

  const byCategory = useMemo(
    () =>
      (Array.isArray(p.byCategory) ? p.byCategory : []).map((r: any) => ({
        name: String(r.category ?? ''),
        value: Number(r.count) || 0,
        share: Number(r.percentage) || 0,
      })),
    [p.byCategory],
  )

  const categoryRanked = useMemo(
    () =>
      (Array.isArray(p.byCategory) ? p.byCategory : []).map((r: any) => ({
        label: String(r.category ?? ''),
        value: Number(r.count) || 0,
      })),
    [p.byCategory],
  )

  const stockTrend = useMemo(
    () =>
      (Array.isArray(p.stockTrend) ? p.stockTrend : []).map((r: any) => ({
        label: String(r.month ?? ''),
        totalStock: Number(r.totalStock) || 0,
      })),
    [p.stockTrend],
  )

  const emptyHint = periodLabel ? `Nothing was recorded between ${periodLabel}.` : undefined

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Distinct parts" value={Number(p.totalParts) || 0} icon={<Package className="h-3.5 w-3.5" />} loading={loading} emphasis />
        <StatTile label="Total value" value={Number(p.totalValue) || 0} unit="SGD" icon={<DollarSign className="h-3.5 w-3.5" />} loading={loading} />
        <StatTile label="Low stock" value={Number(p.lowStockCount) || 0} hint="At or below minimum" icon={<AlertTriangle className="h-3.5 w-3.5" />} loading={loading} />
        <StatTile label="Turnover" value={Number(p.turnoverRate) || 0} unit="×" precision={1} icon={<Repeat className="h-3.5 w-3.5" />} loading={loading} />
      </div>

      <ChartFrame
        title="Parts by category"
        description="Rectangle size is the number of distinct parts"
        height="lg"
        loading={loading}
        empty={byCategory.length === 0}
        emptyMessage="No parts recorded"
        emptyHint={emptyHint}
        icon={<Layers className="h-3.5 w-3.5 text-muted-foreground" />}
      >
        <CategoryTreemap data={byCategory} />
      </ChartFrame>

      <div className="grid gap-3 lg:grid-cols-2">
        <ChartFrame
          title="Category ranking"
          description="Same data, ordered"
          loading={loading}
          empty={categoryRanked.length === 0}
          emptyMessage="No parts recorded"
          emptyHint={emptyHint}
          icon={<Package className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <RankedBar data={categoryRanked} />
        </ChartFrame>

        <DataTable
          title="Parts to reorder"
          description="At or below their minimum level"
          loading={loading}
          rows={Array.isArray(p.criticalParts) ? p.criticalParts : []}
          emptyMessage="Every part is above its minimum"
          columns={[
            { key: 'partName', label: 'Part' },
            { key: 'partNumber', label: 'Number' },
            {
              key: 'currentStock',
              label: 'In stock',
              align: 'right',
              tone: (v) => (Number(v) === 0 ? REPORT_SEMANTIC.bad : REPORT_SEMANTIC.warn),
            },
            { key: 'minStock', label: 'Minimum', align: 'right' },
          ]}
        />
      </div>

      {/*
        Only rendered when there is a real series. A truthful stock trend needs `inventory_history`,
        which is not wired in — the version that used to sit here was the current part count plus
        `Math.sin(index * 0.5) * 50`, i.e. six months that never happened.
      */}
      {stockTrend.length > 0 && (
        <ChartFrame title="Stock level trend" description="Total units held over time" loading={loading}>
          <TrendComposed data={stockTrend} barKey="totalStock" barName="Units held" />
        </ChartFrame>
      )}
    </div>
  )
}
