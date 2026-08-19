'use client'

/**
 * Freshness + refresh control for the SAP Parts module.
 *
 * Its real job is honesty: when SAP is unreachable the page still shows mirrored rows, and this
 * banner is what stops that from silently looking like live data.
 */

import { memo } from 'react'
import { AlertTriangle, Clock, Loader2, RefreshCw, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { formatDateTime } from '@/lib/date-utils'
import type { SapSyncStatusView } from '@/lib/sap-stock-api'

interface SapSyncBannerProps {
  sync: SapSyncStatusView | undefined
  isSyncing: boolean
  onRefresh: () => void
  /** Clear the breaker/latch. Rendered only when there is something to clear. */
  onResetConnection?: () => void
  isResetting?: boolean
  canReset?: boolean
}

function SapSyncBannerComponent({ sync, isSyncing, onRefresh, onResetConnection, isResetting = false, canReset = false }: SapSyncBannerProps) {
  if (!sync) return null

  if (!sync.enabled) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>The SAP integration is turned off on this server.</span>
      </div>
    )
  }

  if (sync.misconfigured) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>{sync.message ?? 'SAP is enabled but not fully configured on this server.'}</span>
      </div>
    )
  }

  const circuitOpen = sync.circuit === 'open'
  const scopeLabel = sync.scope
    ? `${sync.scope.plant} / ${sync.scope.storageLocations.join(', ')}`
    : null

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-card px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground" aria-live="polite">
        <span className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          {sync.lastFinishedAt
            ? <>Synced {formatDateTime(sync.lastFinishedAt)}</>
            : <>Not yet synced</>}
        </span>

        {scopeLabel && (
          <Badge variant="outline" className="font-normal">
            Plant / storage location {scopeLabel}
          </Badge>
        )}

        {sync.isStale && !circuitOpen && (
          <Badge variant="secondary" className="bg-amber-100 text-amber-800 hover:bg-amber-100">
            Showing last synced data
          </Badge>
        )}

        {circuitOpen && (
          <span className="flex items-center gap-1.5 text-amber-700">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            SAP calls paused after repeated failures
          </span>
        )}

        {sync.credentialsSuspect && (
          <span className="flex items-center gap-1.5 text-red-700">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            SAP rejected the service credentials — an administrator must check them
          </span>
        )}

        {sync.lastStatus === 'partial' && (
          // Render the server's recorded reason, not a fixed sentence: it distinguishes an empty
          // scope from a truncated read from the page cap, and only one of those is "no rows".
          <Badge variant="secondary" className="bg-amber-100 text-amber-800 hover:bg-amber-100">
            {sync.lastError || 'Last sync was incomplete — existing data kept'}
          </Badge>
        )}

        {sync.truncated && (
          <Badge variant="secondary" className="bg-red-100 text-red-800 hover:bg-red-100">
            More rows exist in SAP than were fetched — raise the page limit
          </Badge>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
      {/* Only shown when the connection is actually stuck — otherwise it is noise. */}
      {canReset && onResetConnection && (sync.credentialsSuspect || circuitOpen) && (
        <Button variant="outline" size="sm" onClick={onResetConnection} disabled={isResetting}>
          {isResetting
            ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Resetting…</>
            : <>Reset connection</>}
        </Button>
      )}
      {sync.canRefresh && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={isSyncing || sync.isSyncing}
          className="shrink-0"
        >
          {isSyncing || sync.isSyncing ? (
            <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Refreshing…</>
          ) : (
            <><RefreshCw className="mr-2 h-4 w-4" />Refresh from SAP</>
          )}
        </Button>
      )}
      </div>
    </div>
  )
}

export const SapSyncBanner = memo(SapSyncBannerComponent)
