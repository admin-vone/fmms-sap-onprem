'use client'

/**
 * SAP Parts — mirrored SAP stock, standalone from the FMMS Parts module.
 *
 * Deliberately separate from `/parts` (owner decision, 25 Jul): the existing parts page is
 * untouched, so this cannot regress a working screen. SAP is master for this data and it is
 * READ-ONLY here — FMMS never writes parts back to SAP.
 *
 * The page is a shell: all state lives in hooks, all rendering in components, so it stays well
 * under the repo's 300-line rule.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { PageContent, PageHeader, PageLayout } from '@/components/page-layout'
import { TablePagination } from '@/components/common/table-pagination'
import { SapPartsFilters } from '@/components/sap-parts/sap-parts-filters'
import { SapPartsTable } from '@/components/sap-parts/sap-parts-table'
import { SapRowDetailDialog } from '@/components/sap-parts/sap-row-detail-dialog'
import { SapStockStats } from '@/components/sap-parts/sap-stock-stats'
import { SapSyncBanner } from '@/components/sap-parts/sap-sync-banner'
import { useAuthStore } from '@/stores/auth-store'
import { useSapPartsFilters } from '@/hooks/use-sap-parts-filters'
import { useResetSapConnection, useSapStock, useSapStockStats, useSyncSapStock } from '@/hooks/use-sap-stock'
import type { SapStockListResponse, SapStockRowView } from '@/lib/sap-stock-api'

export default function SapPartsPage() {
  const {
    filters,
    queryString,
    isFiltered,
    setSearch,
    setQtyMin,
    setQtyMax,
    setPage,
    toggleSort,
    update,
    reset,
  } = useSapPartsFilters()

  const user = useAuthStore((state) => state.user)

  const { data, isLoading, isFetching, isError, error, refetch } = useSapStock(queryString)
  const sapEnabled = data?.sync?.enabled !== false
  const { data: stats, isLoading: statsLoading } = useSapStockStats(sapEnabled)
  const syncMutation = useSyncSapStock()
  const resetMutation = useResetSapConnection()

  // Keep the last good sync status so the freshness banner — and its Refresh button — survive a
  // failed list request. Losing them exactly when a refresh is needed is the wrong time.
  const lastKnownSyncRef = useRef<SapStockListResponse['sync'] | undefined>(undefined)
  useEffect(() => {
    if (data?.sync) lastKnownSyncRef.current = data.sync
  }, [data?.sync])
  const lastKnownSync = lastKnownSyncRef.current

  const [selectedRow, setSelectedRow] = useState<SapStockRowView | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)

  const handleRowClick = useCallback((row: SapStockRowView) => {
    setSelectedRow(row)
    setDetailOpen(true)
  }, [])

  // Depend on `.mutate`, which is stable, NOT on the mutation object — React Query returns a new
  // object every render, so depending on it made this callback (and the memo on the banner)
  // change identity on every keystroke.
  const syncMutate = syncMutation.mutate
  const handleRefresh = useCallback(() => {
    syncMutate()
  }, [syncMutate])

  const resetMutate = resetMutation.mutate
  const handleResetConnection = useCallback(() => {
    resetMutate()
  }, [resetMutate])

  const rows = data?.rows ?? []
  const pagination = data?.pagination

  return (
    <PageLayout>
      <PageHeader>
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold tracking-tight">SAP Parts</h1>
          <p className="text-sm text-muted-foreground">
            Stock mirrored from SAP. SAP is the master for this data — it is read-only here.
          </p>
        </div>
      </PageHeader>

      <PageContent>
        <div className="space-y-4">
          <SapSyncBanner
            sync={data?.sync ?? lastKnownSync}
            isSyncing={syncMutation.isPending}
            onRefresh={handleRefresh}
            onResetConnection={handleResetConnection}
            isResetting={resetMutation.isPending}
            canReset={user?.accessLevel === 'super_admin'}
          />

          {sapEnabled && <SapStockStats stats={stats} isLoading={statsLoading} />}

          {sapEnabled && (
            <SapPartsFilters
              filters={filters}
              isFiltered={isFiltered}
              onSearchChange={setSearch}
              onQtyMinChange={setQtyMin}
              onQtyMaxChange={setQtyMax}
              onFilterChange={update}
              onReset={reset}
            />
          )}

          <Card className="glass-card">
            <CardContent className="p-0">
              {isError ? (
                // A dead-end error state is a support call. Give a fixed sentence, the technical
                // detail underneath, and a way back.
                <div className="flex flex-col items-center gap-3 p-10 text-center">
                  <AlertCircle className="h-8 w-8 text-slate-300" aria-hidden />
                  <div>
                    <p className="text-sm font-medium text-foreground">Could not load SAP stock.</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {error instanceof Error ? error.message : 'Unknown error'}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => void refetch()}>
                    Try again
                  </Button>
                </div>
              ) : (
                <SapPartsTable
                  rows={rows}
                  isLoading={isLoading}
                  isRefreshing={isFetching && !isLoading}
                  isFiltered={isFiltered}
                  sort={filters.sort}
                  dir={filters.dir}
                  onSort={toggleSort}
                  onRowClick={handleRowClick}
                />
              )}
            </CardContent>
          </Card>

          {pagination && pagination.totalPages > 1 && (
            <TablePagination
              currentPage={pagination.currentPage}
              totalPages={pagination.totalPages}
              hasPrevious={pagination.hasPrevious}
              hasNext={pagination.hasNext}
              onPageChange={setPage}
            />
          )}
        </div>
      </PageContent>

      <SapRowDetailDialog row={selectedRow} open={detailOpen} onOpenChange={setDetailOpen} />
    </PageLayout>
  )
}
