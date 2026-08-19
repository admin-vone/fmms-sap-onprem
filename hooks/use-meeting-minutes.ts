import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { meetingMinutesApi } from '@/lib/meeting-minutes-api';
import { useMeetingMinutesStore } from '@/stores/meeting-minutes-store';
import type { MeetingMinutes, MeetingMinutesFilters } from '@/types/meeting-minutes';

/**
 * Meeting minutes, replacing the server-data half of `stores/meeting-minutes-store.ts`.
 *
 * The selector-hook NAMES and their returned shapes are preserved exactly (`useMeetingMinutesList`,
 * `useMeetingMinutesActions`, `useMeetingMinutesStats`, `useSelectedMeetingMinutes`) — the consumers
 * destructure them, so keeping the contract keeps the diff honest.
 */

export const meetingMinutesKeys = {
  all: ['meeting-minutes'] as const,
  list: (filters: unknown) => [...meetingMinutesKeys.all, 'list', filters] as const,
  stats: () => [...meetingMinutesKeys.all, 'stats'] as const,
};

const EMPTY_PAGINATION = {
  currentPage: 1,
  totalPages: 1,
  totalCount: 0,
  hasNext: false,
  hasPrevious: false,
};

function useInvalidateMeetingMinutes() {
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries({ queryKey: meetingMinutesKeys.all }),
    [queryClient]
  );
}

export function useMeetingMinutesList() {
  const { filters, setFilters } = useMeetingMinutesStore();

  const query = useQuery({
    queryKey: meetingMinutesKeys.list(filters),
    queryFn: async () => {
      const response = await meetingMinutesApi.getAll(filters);

      if (!response.success || !response.data) {
        throw new Error((response as any).message || 'Failed to fetch meeting minutes');
      }

      return response.data;
    },
    staleTime: 60 * 1000,
    retry: 2,
  });

  return {
    meetingMinutes: (query.data?.meetingMinutes ?? []) as MeetingMinutes[],
    pagination: (query.data as any)?.pagination ?? EMPTY_PAGINATION,
    loading: query.isLoading,
    error: query.error ? (query.error as Error).message : null,
    filters,
    setFilters,
    // Setting the filters IS the refetch — the key carries them. `refetch` is a stable identity, so a
    // consumer effect depending on this cannot loop.
    fetchMeetingMinutes: query.refetch,
  };
}

export function useMeetingMinutesActions() {
  const invalidate = useInvalidateMeetingMinutes();

  const create = useMutation({
    mutationFn: (data: any) => meetingMinutesApi.create(data),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => meetingMinutesApi.update(id, data),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => meetingMinutesApi.delete(id),
    onSuccess: invalidate,
  });

  const actionItem = useMutation({
    mutationFn: ({ meetingMinutesId, actionItemId, status }: {
      meetingMinutesId: string;
      actionItemId: string;
      status: string;
    }) => meetingMinutesApi.updateActionItemStatus(meetingMinutesId, actionItemId, status as any),
    onSuccess: invalidate,
  });

  return {
    createMeetingMinutes: (data: any) => create.mutateAsync(data),
    updateMeetingMinutes: (id: string, data: any) => update.mutateAsync({ id, data }),
    deleteMeetingMinutes: (id: string) => remove.mutateAsync(id),
    updateActionItemStatus: (meetingMinutesId: string, actionItemId: string, status: string) =>
      actionItem.mutateAsync({ meetingMinutesId, actionItemId, status }),
    loading:
      create.isPending || update.isPending || remove.isPending || actionItem.isPending,
    error: null as string | null,
  };
}

export function useMeetingMinutesStats() {
  const query = useQuery({
    queryKey: meetingMinutesKeys.stats(),
    queryFn: async () => (await meetingMinutesApi.getStats()).data,
    staleTime: 60 * 1000,
  });

  return {
    stats: query.data ?? null,
    loading: query.isLoading,
    error: query.error ? (query.error as Error).message : null,
    fetchStats: query.refetch,
  };
}

export function useSelectedMeetingMinutes() {
  const {
    selectedMeetingMinutes,
    isViewDialogOpen,
    setSelectedMeetingMinutes,
    setViewDialogOpen,
  } = useMeetingMinutesStore();

  const fetchMeetingMinutesById = useCallback(
    async (id: string) => {
      const response = await meetingMinutesApi.getById(id);

      if (response.success && response.data) {
        setSelectedMeetingMinutes(response.data);
      }

      return response;
    },
    [setSelectedMeetingMinutes]
  );

  return {
    selectedMeetingMinutes,
    isViewDialogOpen,
    loading: false,
    error: null as string | null,
    fetchMeetingMinutesById,
    setSelectedMeetingMinutes,
    setViewDialogOpen,
  };
}
