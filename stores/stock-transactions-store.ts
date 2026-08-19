import { create } from "zustand";
import { devtools } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";
import type { StockTransaction, StockTransactionFilters } from "@/types/stock-transaction";

/**
 * UI STATE ONLY.
 *
 * Transactions and stats come from React Query (`hooks/use-stock-transactions.ts`); the search is
 * derived in the consumer with `useMemo` (`lib/domain/stock/filter-transactions.ts`).
 *
 * `filters` (the SERVER-side query) lives here because it is a UI selection — it feeds the query key.
 * `searchTerm` is the client-side search over the fetched page, which is a different thing.
 */
export interface StockTransactionsUIState {
  filters: StockTransactionFilters;
  searchTerm: string;

  selectedTransaction: StockTransaction | null;
  isCreateDialogOpen: boolean;
  isViewDialogOpen: boolean;
  isDeleteDialogOpen: boolean;
  isStatusUpdateDialogOpen: boolean;

  setFilters: (filters: StockTransactionFilters) => void;
  setSearchTerm: (term: string) => void;
  setSelectedTransaction: (transaction: StockTransaction | null) => void;
  setCreateDialogOpen: (open: boolean) => void;
  setViewDialogOpen: (open: boolean) => void;
  setDeleteDialogOpen: (open: boolean) => void;
  setStatusUpdateDialogOpen: (open: boolean) => void;
}

export const useStockTransactionsStore = create<StockTransactionsUIState>()(
  devtools(
    immer((set) => ({
      filters: {},
      searchTerm: "",

      selectedTransaction: null,
      isCreateDialogOpen: false,
      isViewDialogOpen: false,
      isDeleteDialogOpen: false,
      isStatusUpdateDialogOpen: false,

      setFilters: (filters) =>
        set((state) => {
          state.filters = filters;
        }),

      setSearchTerm: (term) =>
        set((state) => {
          state.searchTerm = term;
        }),

      setSelectedTransaction: (transaction) =>
        set((state) => {
          state.selectedTransaction = transaction;
        }),

      setCreateDialogOpen: (open) =>
        set((state) => {
          state.isCreateDialogOpen = open;
        }),

      setViewDialogOpen: (open) =>
        set((state) => {
          state.isViewDialogOpen = open;
        }),

      setDeleteDialogOpen: (open) =>
        set((state) => {
          state.isDeleteDialogOpen = open;
        }),

      setStatusUpdateDialogOpen: (open) =>
        set((state) => {
          state.isStatusUpdateDialogOpen = open;
        }),
    })),
    {
      name: "stock-transactions-store",
    }
  )
);
