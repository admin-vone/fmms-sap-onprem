import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { assetsApi, type AssetFilters } from '@/lib/assets-api';
import { apiClient } from '@/lib/api';
import { fetchAllPages } from '@/lib/fetch-all-pages';
import { assetDetailToAsset } from '@/lib/domain/assets/transform';
import type { Asset, AssetDetail } from '@/types/asset';

/**
 * Assets for the React Query layer, replacing `stores/assets-store.ts`.
 *
 * Named `-query` because `hooks/use-assets.ts` still exists: a hand-rolled useState/useEffect hook
 * with 3 consumers, which is its own migration. Do not add consumers to that one.
 */

export const assetKeys = {
  all: ['assets'] as const,
  lists: () => [...assetKeys.all, 'list'] as const,
  list: (filters: unknown) => [...assetKeys.lists(), filters] as const,
};

const EMPTY_PAGINATION = {
  currentPage: 1,
  totalPages: 1,
  totalCount: 0,
  hasNext: false,
  hasPrevious: false,
};

/**
 * Location asset counts are a derived aggregate the assets API does not maintain, so every asset
 * write pokes this endpoint. Fire-and-forget, exactly as the store did — a failure here must not
 * fail the write that succeeded.
 */
const updateLocationAssetCounts = async () => {
  try {
    await apiClient.post('/locations/update-asset-counts');
  } catch (error) {
    console.warn('Failed to update location asset counts:', error);
  }
};

/**
 * Every page of the assets list, merged. Dropdowns and the report need every asset, and the list
 * endpoint caps page size — so walk the pages rather than ask for one huge one.
 *
 * Exported as a plain function, not a hook, because the report fetches on a button click. The old
 * code called the store's fetch, waited on a `setTimeout(100)`, then read the store — a race it lost
 * whenever the request took longer than 100ms.
 */
export async function fetchAllAssets(filters: AssetFilters = {}): Promise<Asset[]> {
  const details = await fetchAllPages<AssetDetail>(async (page, limit) => {
    const result = await assetsApi.getAssets({ ...filters, page, limit });
    return {
      items: result?.data?.assets ?? [],
      totalPages: result?.data?.pagination?.totalPages ?? 1,
    };
  });

  return details.map(assetDetailToAsset);
}

export interface UseAssetsOptions extends AssetFilters {
  /** Fetch every page instead of one — for dropdowns that need the whole list. */
  fetchAll?: boolean;
  enabled?: boolean;
}

export function useAssets(options: UseAssetsOptions = {}) {
  const { fetchAll, enabled, ...filters } = options;

  const query = useQuery({
    queryKey: assetKeys.list({ ...filters, fetchAll: !!fetchAll }),
    queryFn: async (): Promise<{ assets: Asset[]; pagination: typeof EMPTY_PAGINATION }> => {
      if (fetchAll) {
        const assets = await fetchAllAssets(filters);
        return { assets, pagination: { ...EMPTY_PAGINATION, totalCount: assets.length } };
      }

      const response = await assetsApi.getAssets({
        ...filters,
        page: filters.page || 1,
        limit: filters.limit ?? 15,
      });

      if (!response.success || !response.data) {
        return { assets: [], pagination: EMPTY_PAGINATION };
      }

      return {
        assets: (response.data.assets ?? []).map((d: AssetDetail) => assetDetailToAsset(d)),
        pagination: response.data.pagination ?? EMPTY_PAGINATION,
      };
    },
    enabled: enabled ?? true,
    staleTime: 60 * 1000,
    retry: 2,
  });

  return {
    ...query,
    assets: query.data?.assets ?? [],
    pagination: query.data?.pagination ?? EMPTY_PAGINATION,
  };
}

export function useInvalidateAssets() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: assetKeys.all });
}

function useAssetMutation<TVars>(
  mutationFn: (vars: TVars) => Promise<any>,
  context: string
) {
  const invalidate = useInvalidateAssets();

  return useMutation({
    mutationFn,
    onSuccess: () => {
      invalidate();
      updateLocationAssetCounts();
    },
    onError: (error) => console.error(`Error ${context} asset:`, error),
  });
}

export function useCreateAsset() {
  return useAssetMutation(async (asset: Partial<AssetDetail>) => {
    const response = await assetsApi.createAsset(asset);

    // assetsApi resolves with { success: false } rather than throwing, and the creation form relies
    // on a rejected promise to show its error. Turn the failure envelope back into a throw.
    if (!response.success || !response.data) {
      throw new Error(response.error || response.message || 'Failed to create asset');
    }

    return assetDetailToAsset(response.data);
  }, 'creating');
}

export function useUpdateAsset() {
  return useAssetMutation(async ({ id, updates }: { id: string; updates: Partial<AssetDetail> }) => {
    const response = await assetsApi.updateAsset(id, updates);

    if (!response.success || !response.data) {
      throw new Error(response.error || response.message || 'Failed to update asset');
    }

    return assetDetailToAsset(response.data);
  }, 'updating');
}

export function useDeleteAsset() {
  return useAssetMutation(async (id: string) => {
    const response = await assetsApi.deleteAsset(id);

    if (!response.success) {
      throw new Error(response.error || response.message || 'Failed to delete asset');
    }

    return response;
  }, 'deleting');
}
