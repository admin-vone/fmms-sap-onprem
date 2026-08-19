import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api';
import type { BannerFormData, BannerMessage } from '@/types/banner';

/**
 * Banner messages, replacing the server-data half of `stores/banner-store.ts`.
 *
 * The store hand-rolled FIVE raw `fetch()` calls, each rebuilding the Authorization header from
 * localStorage. They all go through `apiClient` now — one place that knows how to authenticate.
 */

export const bannerKeys = {
  all: ['banner-messages'] as const,
  list: () => [...bannerKeys.all, 'list'] as const,
};

interface BannerListResponse {
  success?: boolean;
  /** This endpoint returns the rows at the TOP level, not inside `data` — unlike every other one. */
  bannerMessages?: BannerMessage[];
  data?: BannerMessage[] | { bannerMessages?: BannerMessage[] };
  message?: string;
}

const toBanners = (payload: BannerListResponse | undefined): BannerMessage[] => {
  if (Array.isArray(payload?.bannerMessages)) return payload!.bannerMessages!;

  const data = payload?.data;
  if (Array.isArray(data)) return data;
  if (data && Array.isArray((data as any).bannerMessages)) return (data as any).bannerMessages;

  return [];
};

export function useBanners(enabled = true) {
  const query = useQuery({
    queryKey: bannerKeys.list(),
    queryFn: () => apiClient.get<BannerListResponse>('/banner-messages'),
    enabled,
    // The old code refetched every 5 minutes on a timer; the cache does it on demand instead.
    staleTime: 5 * 60 * 1000,
    retry: 2,
  });

  return {
    bannerMessages: toBanners(query.data),
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}

export function useBannerMutations() {
  const queryClient = useQueryClient();

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: bannerKeys.all }),
    [queryClient]
  );

  const create = useMutation({
    mutationFn: (data: BannerFormData) => apiClient.post('/banner-messages', data),
    onSuccess: () => {
      invalidate();
      toast.success('Banner message created successfully');
    },
    onError: (error: Error) => toast.error(error.message || 'Failed to create banner message'),
  });

  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: BannerFormData }) =>
      apiClient.put(`/banner-messages/${id}`, data),
    onSuccess: () => {
      invalidate();
      toast.success('Banner message updated successfully');
    },
    onError: (error: Error) => toast.error(error.message || 'Failed to update banner message'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/banner-messages/${id}`),
    onSuccess: () => {
      invalidate();
      toast.success('Banner message deleted successfully');
    },
    onError: (error: Error) => toast.error(error.message || 'Failed to delete banner message'),
  });

  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiClient.put(`/banner-messages/${id}`, { isActive }),
    onSuccess: invalidate,
    onError: (error: Error) => toast.error(error.message || 'Failed to update banner status'),
  });

  return {
    createBannerMessage: (data: BannerFormData) => create.mutateAsync(data),
    updateBannerMessage: (id: string, data: BannerFormData) => update.mutateAsync({ id, data }),
    deleteBannerMessage: (id: string) => remove.mutateAsync(id),
    toggleBannerStatus: (id: string, isActive: boolean) => toggle.mutateAsync({ id, isActive }),
  };
}
