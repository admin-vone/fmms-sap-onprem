import { useQueryClient } from '@tanstack/react-query';
import { partsApi } from '@/lib/parts-api';
import { createEntityQueries } from '@/hooks/use-entity-queries';

/**
 * Parts are NOT ordinary reference data.
 *
 * `stock-transaction-form.tsx` validates "Insufficient stock. Available: N" against `part.quantity`
 * straight out of this cache, so a stale entry would show the user a quantity that is no longer
 * true. `staleTime: 0` keeps the pre-React-Query behaviour exactly: the list is refetched every time
 * a consumer mounts. The cache still de-duplicates concurrent requests — it just never serves a
 * quantity without revalidating it.
 *
 * (The server is the real guard: approval applies inventory inside one Mongo transaction and rolls
 * the whole thing back on insufficient stock. This only stops the UI from lying beforehand.)
 */
const parts = createEntityQueries('parts', partsApi, { staleTime: 0 });

export const partKeys = parts.keys;

export const useParts = parts.useList;
export const usePart = parts.useDetail;
export const usePartStats = parts.useStats;
export const useCreatePart = parts.useCreate;
export const useUpdatePart = parts.useUpdate;
export const useDeletePart = parts.useDelete;

/**
 * Approving a stock transaction MOVES stock, so every cached part quantity is now wrong.
 * The status route applies inventory server-side; this is what makes the screen agree with it.
 */
export function useInvalidateParts() {
  const queryClient = useQueryClient();

  return () => {
    queryClient.invalidateQueries({ queryKey: partKeys.all });
  };
}
