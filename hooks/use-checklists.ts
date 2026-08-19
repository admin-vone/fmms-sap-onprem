import { useQuery } from '@tanstack/react-query';
import { createEntityQueries } from '@/hooks/use-entity-queries';
import {
  checklistsApi,
  type ChecklistFilters,
  type ChecklistItem,
  type ChecklistListResponse,
} from '@/lib/checklists-api';

/**
 * The checklist library's server state. The writes come from the shared React Query factory, so they
 * get the same key shape and invalidate-on-write behaviour as every other entity. No Zustand store —
 * this is server data.
 */
const checklistQueries = createEntityQueries<ChecklistItem, ChecklistListResponse, never>(
  'checklists',
  checklistsApi,
);

export const checklistKeys = checklistQueries.keys;

/**
 * The read is a plain `useQuery` rather than the factory's `useList` because it needs `enabled`:
 * a schedule form mounts one picker per safety category, and a closed picker must not fetch. The key
 * still sits under `checklistKeys.lists()`, so the factory's invalidation on write reaches it.
 */
export function useChecklists(filters: ChecklistFilters, enabled = true) {
  return useQuery({
    queryKey: checklistKeys.list(JSON.stringify(filters)),
    queryFn: () => checklistsApi.getAll(filters),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

/** Adds lines to the library. Used by the harvest on schedule save and by the library page. */
export const useAddChecklistItems = checklistQueries.useCreate;
export const useUpdateChecklistItem = checklistQueries.useUpdate;
export const useDeleteChecklistItem = checklistQueries.useDelete;
