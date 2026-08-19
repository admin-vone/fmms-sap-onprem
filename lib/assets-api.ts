import { apiClient } from "@/lib/api"
import type { AssetDetail } from "@/types/asset"

export interface AssetApiResponse {
  success: boolean
  data?: any
  message?: string
  error?: string
  pagination?: {
    currentPage: number
    totalPages: number
    totalCount: number
    hasNext: boolean
    hasPrevious: boolean
  }
}

export interface AssetStatsResponse {
  success: boolean
  data?: {
    totalAssets: number
    activeAssets: number
    inactiveAssets: number
    operationalAssets: number
    maintenanceAssets: number
    averageCostPrice: number
    totalValue: number
    categoryBreakdown: Array<{
      _id: string
      count: number
      activeCount: number
      totalValue: number
    }>
    departmentBreakdown: Array<{
      _id: string
      count: number
      totalValue: number
    }>
    conditionBreakdown: Array<{
      _id: string
      count: number
    }>
    manufacturerBreakdown: Array<{
      _id: string
      count: number
    }>
  }
  message?: string
  error?: string
}

export interface AssetFilters {
  search?: string
  category?: string
  department?: string
  status?: string
  condition?: string
  manufacturer?: string
  location?: string
  priceRange?: string
  page?: number
  limit?: number
}

/**
 * `apiClient` THROWS on a non-2xx response; every function here has always resolved with
 * `{ success: false, error }` instead, and the callers branch on that. This shim keeps that
 * contract while the transport (auth header, error envelope) lives in one place.
 */
const settle = async <T extends { success: boolean; error?: string }>(
  call: () => Promise<T>,
  context: string
): Promise<T> => {
  try {
    return await call()
  } catch (error) {
    console.error(`Error ${context}:`, error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    } as T
  }
}

const query = (params: object): string => {
  const searchParams = new URLSearchParams()

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, value.toString())
    }
  })

  return searchParams.toString()
}

export const assetsApi = {
  getAssets: (filters: AssetFilters = {}): Promise<AssetApiResponse> =>
    settle(() => apiClient.get<AssetApiResponse>(`/assets?${query(filters)}`), 'fetching assets'),

  getAssetById: (id: string): Promise<AssetApiResponse> =>
    settle(() => apiClient.get<AssetApiResponse>(`/assets/${id}`), 'fetching asset'),

  createAsset: (assetData: Partial<AssetDetail>): Promise<AssetApiResponse> =>
    settle(() => apiClient.post<AssetApiResponse>('/assets', assetData), 'creating asset'),

  updateAsset: (id: string, updates: Partial<AssetDetail>): Promise<AssetApiResponse> =>
    settle(() => apiClient.put<AssetApiResponse>(`/assets/${id}`, updates), 'updating asset'),

  deleteAsset: (id: string): Promise<AssetApiResponse> =>
    settle(() => apiClient.delete<AssetApiResponse>(`/assets/${id}`), 'deleting asset'),

  getAssetStats: (): Promise<AssetStatsResponse> =>
    settle(() => apiClient.get<AssetStatsResponse>('/assets/stats'), 'fetching asset stats'),

  bulkImportAssets: (assets: Partial<AssetDetail>[]): Promise<AssetApiResponse> =>
    settle(() => apiClient.post<AssetApiResponse>('/assets/bulk-import', { assets }), 'bulk importing assets'),

  updateAssetStatus: (id: string, status: string, remarks?: string): Promise<AssetApiResponse> =>
    settle(
      () => apiClient.patch<AssetApiResponse>(`/assets/${id}/status`, { status, remarks }),
      'updating asset status'
    ),
}

export default assetsApi
