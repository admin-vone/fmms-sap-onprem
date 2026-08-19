import type { Asset, AssetDetail } from '@/types/asset';

/**
 * The API's `AssetDetail` → the list view's `Asset`.
 *
 * This mapping was written THREE times inside `stores/assets-store.ts` (create, update, fetch) and
 * had already drifted: only the fetch copy carried `allocated`/`personnel`, so an asset created in
 * the UI lost its personnel fields until the next refetch. One definition now.
 *
 * `status` is derived from the free-text `statusText` the backend stores — the substring checks are
 * the original ones, kept verbatim.
 */
export function assetDetailToAsset(detail: AssetDetail): Asset {
  const statusText = detail.statusText?.toLowerCase() ?? '';

  const status: Asset['status'] =
    statusText.includes('online') || statusText.includes('operational')
      ? 'operational'
      : statusText.includes('maintenance')
        ? 'maintenance'
        : statusText.includes('stock') || statusText.includes('available')
          ? 'available'
          : 'out-of-service';

  return {
    id: detail.id,
    name: detail.assetName,
    assetTag: detail.serialNo,
    type: detail.category,
    location: detail.location || 'N/A',
    department: detail.department || 'N/A',
    status,
    purchaseDate: detail.purchaseDate || detail.commissioningDate,
    purchasePrice: detail.purchasePrice || detail.costPrice,
    condition: detail.condition || 'good',
    imageSrc: detail.imageSrc,
    categoryName: detail.categoryName,
    allocated: detail.allocated,
    personnel: detail.personnel,
  };
}
