'use client'

/**
 * React Query hooks for the SAP Parts module.
 *
 * Server data lives in React Query, never in a Zustand store (PLAYBOOK §3). One invalidation point
 * after a sync keeps the list, stats and the freshness banner consistent instead of three
 * hand-refreshed copies.
 */

import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError, apiClient } from '@/lib/api'
import { sapStockApi, type SapStockListResponse, type SapStockStatsView, type SapSyncResultView } from '@/lib/sap-stock-api'

export const sapKeys = {
  all: ['sap-stock'] as const,
  enabled: () => ['sap-stock', 'enabled'] as const,
  lists: () => [...sapKeys.all, 'list'] as const,
  list: (filters: string) => [...sapKeys.lists(), { filters }] as const,
  stats: () => [...sapKeys.all, 'stats'] as const,
}

/**
 * `enabled` defaults to true so every existing caller is unchanged. The transaction form passes
 * false while the FMMS part source is selected, so choosing FMMS parts costs no SAP fetch at all.
 */
export function useSapStock(queryString: string, enabled = true) {
  return useQuery<SapStockListResponse>({
    queryKey: sapKeys.list(queryString),
    queryFn: () => sapStockApi.list(queryString),
    enabled,
    // The list reads our own Mongo mirror, so it is cheap; 60s keeps paging snappy without
    // going stale enough to hide a refresh someone just triggered.
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    // Paging must not blank the table — keep the previous page visible while the next loads.
    // NOTE: this makes `isLoading` false on every subsequent fetch, so consumers must surface
    // `isFetching`/`isPlaceholderData` themselves or the UI gives no feedback at all.
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    retry: 1,
  })
}

export function useSapStockStats(enabled = true) {
  return useQuery<SapStockStatsView>({
    queryKey: sapKeys.stats(),
    queryFn: sapStockApi.stats,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    enabled,
    retry: 1,
  })
}

/**
 * Force a refresh from SAP.
 *
 * Every outcome is surfaced to the user — success, partial, 403, 429 and failure all get a toast.
 * A mutation that fails silently is the bug class this codebase already has 258 instances of.
 */
export function useSyncSapStock() {
  const queryClient = useQueryClient()

  return useMutation<SapSyncResultView, unknown, void>({
    mutationFn: sapStockApi.sync,
    onSuccess: (result) => {
      if (result.status === 'partial') {
        // Render the SERVER's reason. It knows whether this was an empty scope, a truncated read
        // or the page cap; the client does not.
        toast.warning('SAP refresh incomplete', {
          description: result.message || 'Existing data was kept.',
        })
      } else {
        const removed = result.rowsSwept > 0 ? `, removed ${result.rowsSwept}` : ''
        toast.success(`Updated ${result.rowsUpserted} rows from SAP${removed}`, {
          description: `${result.rowsFetched} rows fetched in ${(result.durationMs / 1000).toFixed(1)}s`,
        })
      }
      // Invalidate the data queries only. `sapKeys.all` would also match the `enabled` flag, which
      // is deliberately cached for the session because it changes only on a container restart.
      void queryClient.invalidateQueries({ queryKey: sapKeys.lists() })
      void queryClient.invalidateQueries({ queryKey: sapKeys.stats() })
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        if (error.status === 403) {
          toast.error('Only administrators can refresh SAP data')
          return
        }
        if (error.status === 429) {
          toast.warning('Please wait before refreshing again', {
            description: 'SAP refreshes are rate limited to protect the connected system.',
          })
          return
        }
        toast.error('SAP refresh failed', { description: error.message })
        return
      }
      toast.error('SAP refresh failed', {
        description: error instanceof Error ? error.message : 'Unknown error',
      })
    },
  })
}

/**
 * Whether the SAP module is switched on for this deployment.
 *
 * Used by the sidebar to hide the SAP Parts entry entirely when the integration is off. The flag is
 * runtime (not baked), so it has to be asked for rather than read from the bundle — cached for the
 * session because it only changes on a container restart.
 */
export function useSapEnabled() {
  return useQuery<boolean>({
    queryKey: sapKeys.enabled(),
    queryFn: async () => {
      const response = await apiClient.get<{ data: { enabled: boolean } }>('/sap/enabled')
      return response.data.enabled
    },
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    // NOT `false`: the sidebar never unmounts, so a single transient failure at login would hide
    // the module for the whole session with no way for the user to discover it exists.
    retry: 2,
  })
}

/**
 * Clear the SAP circuit breaker and credential latch (super_admin only).
 *
 * The latch has no other exit — before this existed, one bad SAP response disabled the integration
 * until someone restarted the container.
 */
export function useResetSapConnection() {
  const queryClient = useQueryClient()

  return useMutation<void, unknown, void>({
    mutationFn: sapStockApi.resetConnection,
    onSuccess: () => {
      toast.success('SAP connection reset', { description: 'The next refresh will retry.' })
      void queryClient.invalidateQueries({ queryKey: sapKeys.lists() })
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 403) {
        toast.error('Only a super administrator can reset the SAP connection')
        return
      }
      toast.error('Could not reset the SAP connection', {
        description: error instanceof Error ? error.message : 'Unknown error',
      })
    },
  })
}
