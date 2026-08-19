'use client'

/**
 * Summary tiles for the SAP Parts module.
 * One grid, one card shape — the stats idiom this repo has five inconsistent copies of.
 */

import { memo } from 'react'
import { Boxes, Layers, PackageX, Wallet } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatStockValue } from '@/components/sap-parts/sap-parts-table'
import type { SapStockStatsView } from '@/lib/sap-stock-api'

interface SapStockStatsProps {
  stats: SapStockStatsView | undefined
  isLoading: boolean
}

function Tile({
  label,
  value,
  icon,
  hint,
}: {
  label: string
  value: string
  icon: React.ReactNode
  hint?: string
}) {
  return (
    <Card className="glass-card">
      <CardContent className="flex items-center gap-3 p-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-100 text-muted-foreground">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="truncate text-lg font-semibold tabular-nums text-foreground">{value}</p>
          {hint && <p className="truncate text-xs text-slate-400">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  )
}

function SapStockStatsComponent({ stats, isLoading }: SapStockStatsProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="glass-card">
            <CardContent className="flex items-center gap-3 p-4">
              <Skeleton className="h-9 w-9 rounded-md" />
              <div className="w-full space-y-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-5 w-14" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  // Do NOT render zeros when the integration is off or misconfigured: an unavailable measurement
  // shown as "0" reads as a real measurement. This repo has already paid to remove that class of
  // fabricated figure elsewhere.
  if (!stats || stats.enabled === false || stats.misconfigured) return null

  const primaryValue = stats.valueByCurrency[0]
  const extraCurrencies = stats.valueByCurrency.length - 1

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
      <Tile
        label="Materials"
        value={stats.distinctMaterials.toLocaleString()}
        icon={<Layers className="h-4 w-4" />}
        hint={`${stats.totalRows.toLocaleString()} stock rows`}
      />
      <Tile
        label="Unrestricted rows"
        value={stats.unrestrictedRows.toLocaleString()}
        icon={<Boxes className="h-4 w-4" />}
        hint="Stock type 01"
      />
      <Tile
        label="Zero stock"
        value={stats.zeroStockRows.toLocaleString()}
        icon={<PackageX className="h-4 w-4" />}
      />
      <Tile
        label="Stock value"
        value={
          primaryValue
            ? `${formatStockValue(primaryValue.value)} ${primaryValue.currency}`
            : '—'
        }
        icon={<Wallet className="h-4 w-4" />}
        hint={extraCurrencies > 0 ? `+${extraCurrencies} more currency` : 'All synced stock, unfiltered'}
      />
    </div>
  )
}

export const SapStockStats = memo(SapStockStatsComponent)
