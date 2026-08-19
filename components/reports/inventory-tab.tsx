"use client"

import { useMemo } from "react"
import { AlertTriangle, DollarSign, Package, Repeat, Warehouse } from "lucide-react"
import { ChartFrame, StatTile } from "./charts/chart-primitives"
import { CategoryTreemap, RankedBar } from "./charts/report-charts"
import { REPORT_SEMANTIC } from "@/lib/reports/palette"
import { DataTable } from "./data-table"
import type { ReportTabProps } from "./tab-types"

export function InventoryTab({ reportData, loading, periodLabel }: ReportTabProps) {
  const inv = reportData?.inventory ?? {}

  const distribution = useMemo(
    () =>
      (Array.isArray(inv.distribution) ? inv.distribution : []).map((r: any) => ({
        name: String(r.category ?? ''),
        value: Number(r.value) || 0,
        fill: r.fill,
      })),
    [inv.distribution],
  )

  /**
   * Shortfall, not stock level: the useful ranking is how far BELOW its minimum each item is, which
   * is what a storeman acts on. A bar of raw quantity puts the healthiest item at the top.
   */
  const shortfall = useMemo(
    () =>
      (Array.isArray(inv.criticalItems) ? inv.criticalItems : [])
        .map((r: any) => {
          const gap = (Number(r.minStock) || 0) - (Number(r.currentStock) || 0)
          return {
            label: String(r.name ?? ''),
            value: Math.max(gap, 0),
            fill: (Number(r.currentStock) || 0) === 0 ? REPORT_SEMANTIC.bad : REPORT_SEMANTIC.warn,
          }
        })
        .filter((r: { value: number }) => r.value > 0)
        .sort((a: { value: number }, b: { value: number }) => b.value - a.value),
    [inv.criticalItems],
  )

  const emptyHint = periodLabel ? `Stock is counted as at ${periodLabel.split('–').pop()?.trim()}.` : undefined

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Stock value"
          value={Number(inv.totalValue) || 0}
          unit="SGD"
          icon={<DollarSign className="h-3.5 w-3.5" />}
          loading={loading}
          emphasis
        />
        <StatTile label="Items held" value={Number(inv.totalItems) || 0} hint={`${Number(inv.totalParts) || 0} distinct parts`} icon={<Warehouse className="h-3.5 w-3.5" />} loading={loading} />
        <StatTile label="Below minimum" value={Number(inv.lowStockItems) || 0} hint="Need reordering" icon={<AlertTriangle className="h-3.5 w-3.5" />} loading={loading} />
        <StatTile label="Turnover" value={Number(inv.turnoverRate) || 0} unit="×" precision={1} hint="Consumption against holding" icon={<Repeat className="h-3.5 w-3.5" />} loading={loading} />
      </div>

      <ChartFrame
        title="Inventory by category"
        description="Rectangle size is quantity held — a pie would show only the share"
        height="lg"
        loading={loading}
        empty={distribution.length === 0}
        emptyMessage="No stock recorded"
        emptyHint={emptyHint}
        icon={<Package className="h-3.5 w-3.5 text-muted-foreground" />}
      >
        <CategoryTreemap data={distribution} />
      </ChartFrame>

      <div className="grid gap-3 lg:grid-cols-2">
        <ChartFrame
          title="Stock shortfall"
          description="How far below minimum each item sits — red is fully out"
          loading={loading}
          empty={shortfall.length === 0}
          emptyMessage="Every item is at or above its minimum"
          icon={<AlertTriangle className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <RankedBar data={shortfall} valueSuffix=" short" />
        </ChartFrame>

        <DataTable
          title="Items to reorder"
          description="Lowest stock first"
          loading={loading}
          rows={Array.isArray(inv.criticalItems) ? inv.criticalItems : []}
          emptyMessage="Nothing needs reordering"
          columns={[
            { key: 'name', label: 'Item' },
            { key: 'sku', label: 'SKU' },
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
    </div>
  )
}
