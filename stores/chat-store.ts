import { create } from "zustand"
import { devtools, persist } from "zustand/middleware"
import type { Chat } from "@/types/chat"

/**
 * UI STATE ONLY: which chat is open.
 *
 * Chats, messages and participants come from React Query (`hooks/use-chat.ts`). The old store fetched
 * each one imperatively from an effect and hand-spliced the results into local arrays — 402 lines of
 * the cache-by-hand pattern this phase exists to delete.
 */
export interface ChatUIState {
  currentChat: Chat | null
  activeChatId: string | null

  setCurrentChat: (chat: Chat | null) => void
  clearChat: () => void
}

export const useChatStore = create<ChatUIState>()(
  devtools(
    persist(
      (set) => ({
        currentChat: null,
        activeChatId: null,

        setCurrentChat: (chat) =>
          set({ currentChat: chat, activeChatId: chat?.id ?? null }),

        clearChat: () => set({ currentChat: null, activeChatId: null }),
      }),
      {
        name: "chat-store",
        partialize: (state) => ({ activeChatId: state.activeChatId }),
      }
    ),
    { name: "chat-store" }
  )
)
