import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dailyLogActivitiesApi } from '@/lib/daily-log-activity-api';
import { fetchAllPages } from '@/lib/fetch-all-pages';
import type {
  DailyLogActivity,
  DailyLogActivityFilters,
  DailyLogActivityFormData,
} from '@/types/daily-log-activity';

/**
 * Daily-log activities for the React Query layer, replacing `stores/daily-log-activities-store.ts`.
 *
 * Filtering is ENTIRELY server-side here — the store's `filterActivities()` was a documented no-op,
 * because client-side filtering would only ever see the current page. So there is no filter module to
 * extract: the filter values go into the query key, and the key drives the request.
 */

export const dailyLogKeys = {
  all: ['daily-log-activities'] as const,
  list: (filters: unknown) => [...dailyLogKeys.all, 'list', filters] as const,
  detail: (id: string) => [...dailyLogKeys.all, 'detail', id] as const,
  stats: (filters: unknown) => [...dailyLogKeys.all, 'stats', filters] as const,
};

const EMPTY_PAGINATION = {
  currentPage: 1,
  totalPages: 1,
  totalCount: 0,
  hasNext: false,
  hasPrev: false,
};

export function useDailyLogActivities(filters: DailyLogActivityFilters = {}) {
  const query = useQuery({
    queryKey: dailyLogKeys.list(filters),
    queryFn: async () => {
      const response = await dailyLogActivitiesApi.getAll({ limit: 50, ...filters });

      if (!response.success || !response.data) {
        // The page renders this string. `apiClient` already throws on a non-2xx, so this covers the
        // envelope-level failure the API can still report with a 200.
        throw new Error(response.error || 'Failed to fetch activities');
      }

      return {
        activities: response.data.activities,
        pagination: response.data.pagination ?? EMPTY_PAGINATION,
      };
    },
    staleTime: 60 * 1000,
    retry: 2,
  });

  return {
    ...query,
    activities: query.data?.activities ?? [],
    pagination: query.data?.pagination ?? EMPTY_PAGINATION,
    error: query.error ? (query.error as Error).message : null,
  };
}

export function useDailyLogStats(filters: DailyLogActivityFilters = {}) {
  return useQuery({
    queryKey: dailyLogKeys.stats(filters),
    queryFn: async () => {
      const response = await dailyLogActivitiesApi.getStats(filters);

      if (!response.success || !response.data) {
        throw new Error(response.error || 'Failed to fetch statistics');
      }

      return response.data;
    },
    staleTime: 60 * 1000,
  });
}

/**
 * Every activity, for the report. Pages through — the list endpoint caps page size.
 * A plain function, not a hook: the report fetches on demand.
 */
export async function fetchAllActivitiesForReport(
  filters: DailyLogActivityFilters = {}
): Promise<DailyLogActivity[]> {
  return fetchAllPages<DailyLogActivity>(async (page, limit) => {
    const response = await dailyLogActivitiesApi.getAll({ ...filters, page, limit });

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch all activities');
    }

    return {
      items: response.data.activities,
      totalPages: response.data.pagination?.totalPages ?? 1,
    };
  });
}

export function useInvalidateDailyLog() {
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries({ queryKey: dailyLogKeys.all }),
    [queryClient]
  );
}

/**
 * The write actions.
 *
 * These resolve to a BOOLEAN, not a throw — the callers are all written as
 * `const success = await createActivity(data); if (success) { toast… }`, and changing that contract
 * would silently turn every failure into an unhandled rejection.
 */
export function useDailyLogMutations() {
  const invalidate = useInvalidateDailyLog();

  const settle = useCallback(
    async (call: () => Promise<{ success: boolean }>, context: string): Promise<boolean> => {
      try {
        const response = await call();

        if (!response.success) {
          console.error(`Failed to ${context}`);
          return false;
        }

        await invalidate();
        return true;
      } catch (error) {
        console.error(`Failed to ${context}:`, error);
        return false;
      }
    },
    [invalidate]
  );

  const createActivity = useCallback(
    (data: DailyLogActivityFormData) =>
      settle(() => dailyLogActivitiesApi.create(data), 'create activity'),
    [settle]
  );

  const updateActivity = useCallback(
    (id: string, data: Partial<DailyLogActivityFormData>) =>
      settle(() => dailyLogActivitiesApi.update(id, data), 'update activity'),
    [settle]
  );

  const deleteActivity = useCallback(
    (id: string) => settle(() => dailyLogActivitiesApi.delete(id), 'delete activity'),
    [settle]
  );

  const updateActivityStatus = useCallback(
    (id: string, status: string, remarks?: string) =>
      settle(() => dailyLogActivitiesApi.updateStatus(id, status as any, remarks), 'update status'),
    [settle]
  );

  const verifyActivity = useCallback(
    (id: string, adminNotes?: string) =>
      settle(() => dailyLogActivitiesApi.verifyActivity(id, adminNotes), 'verify activity'),
    [settle]
  );

  return {
    createActivity,
    updateActivity,
    deleteActivity,
    updateActivityStatus,
    verifyActivity,
  };
}
