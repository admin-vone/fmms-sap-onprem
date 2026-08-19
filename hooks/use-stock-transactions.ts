import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { stockTransactionsApi } from '@/lib/stock-transactions-api';
import { partKeys } from '@/hooks/use-parts';
import type {
  StockTransaction,
  StockTransactionFilters,
  StockTransactionFormData,
} from '@/types/stock-transaction';

/**
 * Stock transactions, replacing the server-data half of `stores/stock-transactions-store.ts`.
 *
 * ⚠️ Approving a transaction MOVES STOCK — the server applies inventory inside one Mongo transaction.
 * So every write here invalidates the PARTS cache too, otherwise the stock form keeps validating
 * "Available: N" against a quantity that is no longer true. That is why `partKeys` is imported.
 */

export const stockTransactionKeys = {
  all: ['stock-transactions'] as const,
  list: (filters: unknown) => [...stockTransactionKeys.all, 'list', filters] as const,
  stats: () => [...stockTransactionKeys.all, 'stats'] as const,
};

const EMPTY_PAGINATION = {
  currentPage: 1,
  totalPages: 1,
  totalCount: 0,
  hasNext: false,
  hasPrevious: false,
};

export function useStockTransactions(filters: StockTransactionFilters = {}) {
  const query = useQuery({
    queryKey: stockTransactionKeys.list(filters),
    queryFn: async () => {
      const response = await stockTransactionsApi.getAll(filters);

      if (!response.success) {
        throw new Error((response as any).message || 'Failed to fetch stock transactions');
      }

      return response.data;
    },
    staleTime: 30 * 1000,
    retry: 2,
  });

  return {
    ...query,
    transactions: (query.data?.transactions ?? []) as StockTransaction[],
    pagination: query.data?.pagination ?? EMPTY_PAGINATION,
  };
}

export function useStockTransactionStats() {
  return useQuery({
    queryKey: stockTransactionKeys.stats(),
    queryFn: async () => (await stockTransactionsApi.getStats()).data,
    staleTime: 60 * 1000,
  });
}

/** Stock moved (or may have moved) — the transactions list, its stats, AND every part quantity. */
export function useInvalidateStockTransactions() {
  const queryClient = useQueryClient();

  return useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: stockTransactionKeys.all }),
      queryClient.invalidateQueries({ queryKey: partKeys.all }),
    ]);
  }, [queryClient]);
}

export function useStockTransactionMutations() {
  const invalidate = useInvalidateStockTransactions();

  const createTransaction = useMutation({
    mutationFn: (data: StockTransactionFormData) => stockTransactionsApi.create(data),
    onSuccess: invalidate,
  });

  const updateTransaction = useMutation({
    mutationFn: ({ id, data }: { id: string; data: StockTransactionFormData }) =>
      stockTransactionsApi.update(id, data),
    onSuccess: invalidate,
  });

  const updateTransactionStatus = useMutation({
    mutationFn: ({ id, status, notes }: { id: string; status: string; notes?: string }) =>
      stockTransactionsApi.updateStatus(id, { status: status as any, notes }),
    onSuccess: invalidate,
  });

  const deleteTransaction = useMutation({
    mutationFn: (id: string) => stockTransactionsApi.delete(id),
    onSuccess: invalidate,
  });

  return {
    // The callers `await` these and catch, so they must THROW on failure — mutateAsync does.
    createTransaction: (data: StockTransactionFormData) => createTransaction.mutateAsync(data),
    updateTransaction: (id: string, data: StockTransactionFormData) =>
      updateTransaction.mutateAsync({ id, data }),
    updateTransactionStatus: (id: string, status: string, notes?: string) =>
      updateTransactionStatus.mutateAsync({ id, status, notes }),
    deleteTransaction: (id: string) => deleteTransaction.mutateAsync(id),

    isCreating: createTransaction.isPending,
    isUpdating: updateTransaction.isPending || updateTransactionStatus.isPending,
    isDeleting: deleteTransaction.isPending,
  };
}
