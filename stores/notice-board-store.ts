import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import type { NoticeBoard, NoticeBoardFilters } from '@/types/notice-board';

/**
 * UI STATE ONLY.
 *
 * Notices come from React Query (`hooks/use-notice-board.ts`); the search is derived in the consumer
 * with `useMemo`. `filters` is the SERVER query (a UI selection that feeds the query key);
 * `searchTerm` is the client-side search over the fetched page.
 */
export interface NoticeBoardUIState {
  filters: NoticeBoardFilters;
  searchTerm: string;

  isDialogOpen: boolean;
  currentNotice: NoticeBoard | null;

  setFilters: (filters: NoticeBoardFilters) => void;
  setSearchTerm: (term: string) => void;
  setDialogOpen: (open: boolean) => void;
  setCurrentNotice: (notice: NoticeBoard | null) => void;
  setEditNotice: (notice: NoticeBoard) => void;
}

export const useNoticeBoardStore = create<NoticeBoardUIState>()(
  devtools(
    immer((set) => ({
      filters: {},
      searchTerm: '',

      isDialogOpen: false,
      currentNotice: null,

      setFilters: (filters) =>
        set((state) => {
          state.filters = filters;
        }),

      setSearchTerm: (term) =>
        set((state) => {
          state.searchTerm = term;
        }),

      setDialogOpen: (open) =>
        set((state) => {
          state.isDialogOpen = open;
          if (!open) {
            state.currentNotice = null;
          }
        }),

      setCurrentNotice: (notice) =>
        set((state) => {
          state.currentNotice = notice;
        }),

      setEditNotice: (notice) =>
        set((state) => {
          state.currentNotice = notice;
          state.isDialogOpen = true;
        }),
    })),
    { name: 'notice-board-store' }
  )
);
