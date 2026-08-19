"use client"

import { useMemo } from "react"
import { ArrowLeftRight, CheckCircle2, Clock, DollarSign } from "lucide-react"
import { ChartFrame, StatTile } from "./charts/chart-primitives"
import { DonutBreakdown, RankedBar, TrendComposed } from "./charts/report-charts"
import { REPORT_SEMANTIC, seriesColor } from "@/lib/reports/palette"
import { DataTable } from "./data-table"
import type { ReportTabProps } from "./tab-types"

export function TransactionsTab({ reportData, loading, periodLabel }: ReportTabProps) {
  const t = reportData?.transactions ?? {}

  const volume = useMemo(() => {
    const rows: any[] = Array.isArray(t.volumeTrend) ? t.volumeTrend : []
    let running = 0
    return rows.map((r) => {
      running += Number(r.value) || 0
      return {
        label: String(r.month ?? ''),
        volume: Number(r.volume) || 0,
        value: Number(r.value) || 0,
        cumulativeValue: running,
      }
    })
  }, [t.volumeTrend])

  const byType = useMemo(
    () =>
      (Array.isArray(t.byType) ? t.byType : []).map((r: any, i: number) => ({
        name: String(r.type ?? ''),
        value: Number(r.count) || 0,
        fill: seriesColor(i),
      })),
    [t.byType],
  )

  const valueByType = useMemo(
    () =>
      (Array.isArray(t.byType) ? t.byType : [])
        .map((r: any, i: number) => ({ label: String(r.type ?? ''), value: Number(r.count) || 0, fill: seriesColor(i) }))
        .sort((a: { value: number }, b: { value: number }) => b.value - a.value),
    [t.byType],
  )

  const emptyHint = periodLabel ? `Nothing was recorded between ${periodLabel}.` : undefined

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Transactions" value={Number(t.totalTransactions) || 0} icon={<ArrowLeftRight className="h-3.5 w-3.5" />} loading={loading} emphasis />
        <StatTile label="Total value" value={Number(t.totalValue) || 0} unit="SGD" icon={<DollarSign className="h-3.5 w-3.5" />} loading={loading} />
        <StatTile label="Completed" value={Number(t.completedCount) || 0} icon={<CheckCircle2 className="h-3.5 w-3.5" />} loading={loading} />
        <StatTile label="Pending approval" value={Number(t.pendingCount) || 0} hint="Awaiting a decision" icon={<Clock className="h-3.5 w-3.5" />} loading={loading} />
      </div>

      <ChartFrame
        title="Movement volume and value"
        description="Bars are the count; the line is the cumulative value moved"
        height="lg"
        loading={loading}
        empty={volume.length === 0}
        emptyMessage="No stock movements in this period"
        emptyHint={emptyHint}
        icon={<ArrowLeftRight className="h-3.5 w-3.5 text-muted-foreground" />}
      >
        <TrendComposed
          data={volume}
          barKey="volume"
          barName="Transactions"
          lineKey="cumulativeValue"
          lineName="Cumulative value"
        />
      </ChartFrame>

      <div className="grid gap-3 lg:grid-cols-2">
        <ChartFrame
          title="Movement mix"
          description="Receipts, issues, transfers"
          loading={loading}
          empty={byType.length === 0}
          emptyMessage="No stock movements in this period"
          emptyHint={emptyHint}
          icon={<ArrowLeftRight className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <DonutBreakdown data={byType} totalLabel="movements" />
        </ChartFrame>

        <ChartFrame
          title="By type, ranked"
          description="Which movement dominates the period"
          loading={loading}
          empty={valueByType.length === 0}
          emptyMessage="No stock movements in this period"
          emptyHint={emptyHint}
          icon={<ArrowLeftRight className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <RankedBar data={valueByType} />
        </ChartFrame>
      </div>

      <DataTable
        title="Recent movements"
        description="Most recent first"
        loading={loading}
        rows={Array.isArray(t.recent) ? t.recent : []}
        emptyMessage="No stock movements in this period"
        columns={[
          { key: 'transactionNumber', label: 'Number' },
          { key: 'description', label: 'Description' },
          {
            key: 'type',
            label: 'Type',
            tone: (v) =>
              /receipt/i.test(String(v)) ? REPORT_SEMANTIC.good : /issue/i.test(String(v)) ? REPORT_SEMANTIC.warn : REPORT_SEMANTIC.neutral,
          },
          { key: 'amount', label: 'Value', align: 'right', format: (v) => `S$${(Number(v) || 0).toLocaleString()}` },
          { key: 'date', label: 'Date', align: 'right' },
        ]}
      />
    </div>
  )
}
