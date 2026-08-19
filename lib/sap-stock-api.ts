/**
 * Browser-side API for the SAP Parts module.
 *
 * Goes through `apiClient` like every other module — no raw fetch in the UI layer (PLAYBOOK §3),
 * so the bearer token, error envelope and `ApiError` (status + details[]) all behave consistently.
 *
 * Nothing here talks to SAP. It talks to OUR API, which serves the Mongo mirror.
 */

import { apiClient } from '@/lib/api'

export interface SapStockRowView {
  rowKey: string
  material: string
  description: string | null
  plant: string
  storageLocation: string
  batch: string
  stockType: string
  baseUnit: string
  /** SAP's verbatim decimal string — display this, never a parsed float. */
  quantity: string
  quantityValue: number
  movingPrice: string | null
  currency: string | null
  stockValue: number | null
  department: string | null
  syncedAt: string
  linkedPart: { id: string; partNumber: string } | null
}

export interface SapSyncStatusView {
  enabled: boolean
  misconfigured?: boolean
  message?: string
  scope?: { plant: string; storageLocations: string[] }
  lastFinishedAt?: string | null
  lastStatus?: 'success' | 'partial' | 'failed' | null
  lastError?: string | null
  rowsSwept?: number
  truncated?: boolean
  isStale?: boolean
  isSyncing?: boolean
  circuit?: 'closed' | 'open' | 'halfOpen'
  credentialsSuspect?: boolean
  canRefresh?: boolean
}

export interface SapPaginationView {
  currentPage: number
  totalPages: number
  totalCount: number
  hasNext: boolean
  hasPrevious: boolean
}

export interface SapStockListResponse {
  rows: SapStockRowView[]
  pagination: SapPaginationView
  sync: SapSyncStatusView
}

export interface SapStockStatsView {
  enabled: boolean
  misconfigured?: boolean
  totalRows: number
  distinctMaterials: number
  unrestrictedRows: number
  zeroStockRows: number
  valueByCurrency: Array<{ currency: string; value: number }>
  lastFinishedAt: string | null
}

export interface SapSyncResultView {
  /** The server's accurate outcome sentence — the UI must render THIS, not its own guess. */
  message: string
  status: 'success' | 'partial' | 'failed'
  runId: string
  rowsFetched: number
  rowsUpserted: number
  rowsSwept: number
  descriptionsResolved: number
  durationMs: number
  finishedAt: string
}

interface Envelope<T> {
  success: boolean
  data: T
  message?: string
}

export const sapStockApi = {
  async list(queryString: string): Promise<SapStockListResponse> {
    const suffix = queryString ? `?${queryString}` : ''
    const response = await apiClient.get<Envelope<SapStockListResponse>>(`/sap/stock${suffix}`)
    return response.data
  },

  async stats(): Promise<SapStockStatsView> {
    const response = await apiClient.get<Envelope<SapStockStatsView>>('/sap/stock/stats')
    return response.data
  },

  /** Clear the circuit breaker / credential latch (super_admin only). */
  async resetConnection(): Promise<void> {
    await apiClient.post<Envelope<unknown>>('/sap/connection/reset')
  },

  async sync(): Promise<SapSyncResultView> {
    const response = await apiClient.post<Envelope<SapSyncResultView>>('/sap/stock/sync')
    // Carry `message` through: the server computes the real reason a sync was partial (truncated
    // read, page cap, empty scope) and the UI previously discarded it and printed a fixed
    // "SAP returned no rows" — a false statement about the client's stock on the one screen
    // whose job is to prevent exactly that.
    return { ...response.data, message: response.message ?? '' }
  },
}
