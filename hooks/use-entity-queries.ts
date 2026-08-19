import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { entityKeys, type EntityKeys } from '@/lib/query-keys';

/**
 * The one server-data layer for the browser.
 *
 * Copied from `hooks/use-departments.ts` — the only correct React Query module in the repo (key
 * factory + staleTime + invalidation on mutate) — and generalised. It replaces the Zustand stores
 * that held server data, each of which hand-spliced its local array after every mutation because it
 * had no cache.
 *
 * Zustand stays for UI state only. Filtering belongs in a `useMemo` in the consumer, NOT in the
 * store: the old stores called `get().filterX()` inside an immer `set()` recipe, where the nested
 * write is discarded — which is why the maintenance search box and filters do nothing today. Deriving
 * the filtered list in the consumer makes that bug structurally impossible.
 */

const FIVE_MINUTES = 5 * 60 * 1000;
const TEN_MINUTES = 10 * 60 * 1000;

/**
 * The write signatures are intentionally loose. Each `lib/*-api.ts` client types its own create /
 * update payload differently (`Omit<Part, 'id'|…>` here, `Partial<Department>` there); pinning them
 * would force a cast at every call site instead of one here. Reads stay typed — that is what the
 * consumers actually render.
 */
export interface EntityApi<TEntity, TList, TStats> {
  getAll: (filters?: any) => Promise<TList>;
  getById?: (id: string) => Promise<any>;
  getStats?: () => Promise<TStats>;
  create?: (data: any) => Promise<any>;
  update?: (id: string, updates: any) => Promise<any>;
  delete?: (id: string) => Promise<any>;
}

export interface EntityQueryOptions {
  /** How long a list stays fresh before a refetch. Matches use-departments' 5 minutes. */
  staleTime?: number;
  statsStaleTime?: number;
  retry?: number;
}

export function createEntityQueries<TEntity, TList = any, TStats = any>(
  entity: string,
  api: EntityApi<TEntity, TList, TStats>,
  options: EntityQueryOptions = {}
) {
  const keys: EntityKeys = entityKeys(entity);
  const staleTime = options.staleTime ?? FIVE_MINUTES;
  const statsStaleTime = options.statsStaleTime ?? TEN_MINUTES;
  const retry = options.retry ?? 2;

  /** Invalidate everything a write can affect: the list and the stats. */
  const invalidateCollections = (queryClient: ReturnType<typeof useQueryClient>) => {
    queryClient.invalidateQueries({ queryKey: keys.lists() });
    queryClient.invalidateQueries({ queryKey: keys.stats() });
  };

  return {
    keys,

    useList(filters?: any) {
      return useQuery({
        queryKey: filters ? keys.list(JSON.stringify(filters)) : keys.lists(),
        queryFn: () => api.getAll(filters),
        staleTime,
        retry,
      });
    },

    useDetail(id: string) {
      return useQuery({
        queryKey: keys.detail(id),
        queryFn: () => api.getById!(id),
        enabled: !!id && !!api.getById,
        staleTime,
      });
    },

    useStats() {
      return useQuery({
        queryKey: keys.stats(),
        queryFn: () => api.getStats!(),
        enabled: !!api.getStats,
        staleTime: statsStaleTime,
      });
    },

    useCreate() {
      const queryClient = useQueryClient();

      return useMutation({
        mutationFn: (data: any) => api.create!(data),
        onSuccess: () => invalidateCollections(queryClient),
        onError: (error) => console.error(`Error creating ${entity}:`, error),
      });
    },

    useUpdate() {
      const queryClient = useQueryClient();

      return useMutation({
        mutationFn: ({ id, updates }: { id: string; updates: any }) => api.update!(id, updates),
        onSuccess: (data, variables) => {
          queryClient.setQueryData(keys.detail(variables.id), data);
          invalidateCollections(queryClient);
        },
        onError: (error) => console.error(`Error updating ${entity}:`, error),
      });
    },

    useDelete() {
      const queryClient = useQueryClient();

      return useMutation({
        mutationFn: (id: string) => api.delete!(id),
        onSuccess: (_data, deletedId: string) => {
          queryClient.removeQueries({ queryKey: keys.detail(deletedId) });
          invalidateCollections(queryClient);
        },
        onError: (error) => console.error(`Error deleting ${entity}:`, error),
      });
    },
  };
}
