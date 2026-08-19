import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { noticeBoardApi } from '@/lib/notice-board-api';
import type {
  NoticeBoard,
  NoticeBoardFilters,
  NoticeBoardFormData,
} from '@/types/notice-board';

/** Notice board, replacing the server-data half of `stores/notice-board-store.ts`. */

export const noticeBoardKeys = {
  all: ['notice-board'] as const,
  list: (filters: unknown) => [...noticeBoardKeys.all, 'list', filters] as const,
  stats: () => [...noticeBoardKeys.all, 'stats'] as const,
};

const EMPTY_PAGINATION = {
  currentPage: 1,
  totalPages: 1,
  totalCount: 0,
  hasNext: false,
  hasPrevious: false,
};

export function useNotices(filters: NoticeBoardFilters = {}) {
  const query = useQuery({
    queryKey: noticeBoardKeys.list(filters),
    queryFn: async () => {
      const response = await noticeBoardApi.getAll(filters);

      if (!response.success || !response.data) {
        throw new Error((response as any).message || 'Failed to fetch notices');
      }

      return response.data;
    },
    staleTime: 60 * 1000,
    retry: 2,
  });

  return {
    notices: (query.data?.notices ?? []) as NoticeBoard[],
    pagination: (query.data as any)?.pagination ?? EMPTY_PAGINATION,
    isLoading: query.isLoading,
  };
}

export function useInvalidateNotices() {
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries({ queryKey: noticeBoardKeys.all }),
    [queryClient]
  );
}

export function useNoticeMutations() {
  const invalidate = useInvalidateNotices();

  const createNotice = useMutation({
    mutationFn: (data: NoticeBoardFormData) => noticeBoardApi.create(data),
    onSuccess: invalidate,
  });

  const updateNotice = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<NoticeBoardFormData> }) =>
      noticeBoardApi.update(id, data),
    onSuccess: invalidate,
  });

  const deleteNotice = useMutation({
    mutationFn: (id: string) => noticeBoardApi.delete(id),
    onSuccess: invalidate,
  });

  const togglePublishNotice = useMutation({
    mutationFn: ({ id, isPublished }: { id: string; isPublished: boolean }) =>
      noticeBoardApi.togglePublish(id, isPublished),
    onSuccess: invalidate,
  });

  return {
    createNotice: (data: NoticeBoardFormData) => createNotice.mutateAsync(data),
    updateNotice: (id: string, data: Partial<NoticeBoardFormData>) =>
      updateNotice.mutateAsync({ id, data }),
    deleteNotice: (id: string) => deleteNotice.mutateAsync(id),
    togglePublishNotice: (id: string, isPublished: boolean) =>
      togglePublishNotice.mutateAsync({ id, isPublished }),

    isCreating: createNotice.isPending,
    isUpdating: updateNotice.isPending,
  };
}

/** The notice search — client-side over the fetched page. Moved verbatim from the store. */
export function filterNotices(notices: NoticeBoard[], searchTerm: string): NoticeBoard[] {
  if (!searchTerm.trim()) return notices;

  const searchLower = searchTerm.toLowerCase();

  return notices.filter(
    (notice) =>
      notice.title.toLowerCase().includes(searchLower) ||
      notice.content.toLowerCase().includes(searchLower) ||
      notice.tags.some((tag) => tag.toLowerCase().includes(searchLower)) ||
      notice.createdByName.toLowerCase().includes(searchLower)
  );
}
