import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { activityLogApi } from '@/lib/activity-log-api';
import type { ActivityLogFilters, CreateActivityLogRequest } from '@/types/activity-log';

/**
 * Activity logs, replacing `stores/activity-log-store.ts`.
 *
 * The store held nothing that was not server data — its only consumer already keeps every filter in
 * local `useState` and just pushed them into the store to trigger a fetch. So the filters go straight
 * into the query key instead, and the store is gone.
 */

export const activityLogKeys = {
  all: ['activity-logs'] as const,
  list: (filters: unknown) => [...activityLogKeys.all, 'list', filters] as const,
};

const EMPTY_PAGINATION = {
  page: 1,
  limit: 50,
  total: 0,
  totalPages: 0,
  hasNext: false,
  hasPrev: false,
};

const EMPTY_SUMMARY = {
  totalActivities: 0,
  byModule: {} as Record<string, number>,
  byStatus: {} as Record<string, number>,
  byPriority: {} as Record<string, number>,
};

export function useActivityLogs(filters: ActivityLogFilters = {}) {
  // The list is paged imperatively (prev/next buttons), so the page is local and joins the key.
  const [page, setPage] = useState(1);
  const queryKeyFilters = { ...filters, page };

  const query = useQuery({
    queryKey: activityLogKeys.list(queryKeyFilters),
    queryFn: async () => {
      const response = await activityLogApi.getAll(queryKeyFilters);

      if (!response.success || !response.data) {
        throw new Error(response.message || 'Failed to fetch activity logs');
      }

      return response.data;
    },
    staleTime: 60 * 1000,
    retry: 2,
  });

  return {
    logs: query.data?.logs ?? [],
    pagination: query.data?.pagination ?? EMPTY_PAGINATION,
    summary: query.data?.summary ?? EMPTY_SUMMARY,
    loading: query.isLoading,
    error: query.error ? (query.error as Error).message : null,
    refetch: query.refetch,
    setPage,
  };
}

export function useActivityLogMutations() {
  const queryClient = useQueryClient();

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: activityLogKeys.all }),
    [queryClient]
  );

  /** Boolean-returning, like the store's — the callers branch on it rather than catching. */
  const settle = useCallback(
    async (call: () => Promise<{ success: boolean; message?: string }>, context: string) => {
      try {
        const response = await call();

        if (!response.success) {
          console.error(`Failed to ${context}:`, response.message);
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

  const createLog = useCallback(
    (data: CreateActivityLogRequest) => settle(() => activityLogApi.create(data), 'create activity log'),
    [settle]
  );

  const deleteLog = useCallback(
    (id: string) => settle(() => activityLogApi.delete(id), 'delete activity log'),
    [settle]
  );

  return { createLog, deleteLog };
}
