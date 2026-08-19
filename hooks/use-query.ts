'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { fetchAllPages } from '@/lib/fetch-all-pages';

// Generic types for API responses
interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
}

interface ApiPagination {
  currentPage: number;
  totalPages: number;
  totalCount: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

interface ApiListResponse<T> {
  success: boolean;
  // The rows live under an endpoint-specific key ('departments', 'shiftDetails', …) alongside
  // `pagination`, so the index signature has to admit the pagination object too — it cannot be
  // `T[]` only, which is what the compiler was objecting to.
  data: {
    [key: string]: T[] | ApiPagination | undefined;
    pagination?: ApiPagination;
  };
  message: string;
}

interface UseQueryOptions {
  enabled?: boolean;
  staleTime?: number;
  refetchOnWindowFocus?: boolean;
}

interface UseMutationCallbacks<T> {
  onSuccess?: (data: T) => void;
  onError?: (error: Error) => void;
}

export function useCommonQuery<T>(
  queryKey: (string | number)[],
  endpoint: string,
  options: UseQueryOptions = {}
) {
  return useQuery({
    queryKey,
    queryFn: () => apiClient.get<T>(endpoint),
    staleTime: options.staleTime || 60 * 1000, // 1 minute
    refetchOnWindowFocus: options.refetchOnWindowFocus ?? false,
    enabled: options.enabled ?? true,
  });
}

/**
 * Same contract as `useCommonQuery`, but walks every page of a list endpoint and
 * returns one envelope with all rows merged into `data[itemsKey]`. Use it where a
 * dropdown or report needs the whole collection — list endpoints cap page size, so
 * a single request would silently return only the first page.
 */
export function useAllPagesQuery<T>(
  queryKey: (string | number)[],
  endpoint: string,
  itemsKey: string,
  options: UseQueryOptions = {}
) {
  return useQuery({
    queryKey,
    queryFn: async () => {
      const separator = endpoint.includes('?') ? '&' : '?';
      let envelope: any = null;

      const items = await fetchAllPages<any>(async (page, limit) => {
        const result: any = await apiClient.get(`${endpoint}${separator}page=${page}&limit=${limit}`);
        if (!envelope) envelope = result;
        return {
          items: result?.data?.[itemsKey] ?? [],
          totalPages: result?.data?.pagination?.totalPages ?? 1,
        };
      });

      return {
        ...envelope,
        data: { ...envelope?.data, [itemsKey]: items },
      } as T;
    },
    staleTime: options.staleTime || 60 * 1000,
    refetchOnWindowFocus: options.refetchOnWindowFocus ?? false,
    enabled: options.enabled ?? true,
  });
}

export function useCommonMutation<TData, TVariables = any>(
  mutationFn: (variables: TVariables) => Promise<TData>,
  options: {
    invalidateQueries?: (string | number)[][];
    onSuccess?: (data: TData, variables: TVariables) => void;
    onError?: (error: Error, variables: TVariables) => void;
  } = {}
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (data, variables) => {
      // Invalidate specified queries
      if (options.invalidateQueries) {
        options.invalidateQueries.forEach(queryKey => {
          queryClient.invalidateQueries({ queryKey });
        });
      }
      
      // Call custom onSuccess if provided
      options.onSuccess?.(data, variables);
    },
    onError: options.onError,
  });
}

// Specific hooks for CRUD operations
export function useCreateMutation<TData, TVariables>(
  endpoint: string,
  queryKeysToInvalidate: (string | number)[][],
  callbacks: UseMutationCallbacks<TData> = {}
) {
  return useCommonMutation<TData, TVariables>(
    (variables) => apiClient.post<TData>(endpoint, variables),
    {
      invalidateQueries: queryKeysToInvalidate,
      onSuccess: callbacks.onSuccess,
      onError: callbacks.onError,
    }
  );
}

export function useUpdateMutation<TData, TVariables>(
  endpoint: (id: string | number) => string,
  queryKeysToInvalidate: (string | number)[][],
  callbacks: UseMutationCallbacks<TData> = {}
) {
  return useCommonMutation<TData, TVariables & { id: string | number }>(
    ({ id, ...variables }) => apiClient.put<TData>(endpoint(id), variables),
    {
      invalidateQueries: queryKeysToInvalidate,
      onSuccess: callbacks.onSuccess,
      onError: callbacks.onError,
    }
  );
}

export function useDeleteMutation<TData = { success: boolean; message: string }>(
  endpoint: (id: string | number) => string,
  queryKeysToInvalidate: (string | number)[][],
  callbacks: UseMutationCallbacks<TData> = {}
) {
  return useCommonMutation<TData, { id: string | number }>(
    ({ id }) => apiClient.delete<TData>(endpoint(id)),
    {
      invalidateQueries: queryKeysToInvalidate,
      onSuccess: callbacks.onSuccess,
      onError: callbacks.onError,
    }
  );
}
