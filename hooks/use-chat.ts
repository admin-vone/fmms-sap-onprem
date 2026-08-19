import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chatApi } from '@/lib/chat-api';
import type { Chat, Message, SendMessageData } from '@/types/chat';

/**
 * Chat, replacing the server-data half of `stores/chat-store.ts`.
 *
 * Only the SELECTED chat is UI state (`stores/chat-store.ts` keeps that). Chats, messages and
 * participants are server data: the store fetched each imperatively from an effect and hand-spliced
 * the result, which is exactly the pattern the cache exists to remove.
 *
 * ⚠️ `GET /api/chat/department` CREATES the department's room on first read (a GET with a write side
 * effect — see STATE.md). It is therefore called ONCE via a mutation-shaped hook, not on every render.
 */

export const chatKeys = {
  all: ['chat'] as const,
  rooms: () => [...chatKeys.all, 'rooms'] as const,
  messages: (chatId: string) => [...chatKeys.all, 'messages', chatId] as const,
  participants: (chatId: string) => [...chatKeys.all, 'participants', chatId] as const,
};

const MESSAGE_POLL_MS = 15 * 1000;

export function useDepartmentChats(enabled = true) {
  const query = useQuery({
    queryKey: chatKeys.rooms(),
    queryFn: async () => (await chatApi.rooms.getDepartmentChats({})).data,
    enabled,
    staleTime: 30 * 1000,
  });

  return {
    chats: query.data?.chats ?? ([] as Chat[]),
    isLoadingChats: query.isLoading,
  };
}

export function useChatMessages(chatId: string | undefined) {
  const query = useQuery({
    queryKey: chatKeys.messages(chatId ?? ''),
    queryFn: async () => (await chatApi.messages.getChatMessages(chatId!, {})).data,
    enabled: !!chatId,
    // A chat has to move on its own; the store had no polling for messages at all, so this is the one
    // place the new layer does MORE than the old one — messages now arrive without a manual refresh.
    refetchInterval: MESSAGE_POLL_MS,
    staleTime: 0,
  });

  return {
    messages: query.data?.messages ?? ([] as Message[]),
    isLoadingMessages: query.isLoading,
  };
}

export function useChatParticipants(chatId: string | undefined) {
  const query = useQuery({
    queryKey: chatKeys.participants(chatId ?? ''),
    queryFn: async () => (await chatApi.participants.getChatParticipants(chatId!)).data,
    enabled: !!chatId,
    staleTime: 60 * 1000,
  });

  return {
    participants: query.data?.participants ?? [],
    isLoadingParticipants: query.isLoading,
  };
}

/** The department room, created on first call. Deliberately imperative — see the note above. */
export function useEnsureDepartmentChat() {
  const queryClient = useQueryClient();

  return useCallback(async (): Promise<Chat> => {
    const response = await chatApi.rooms.getOrCreateDepartmentChat();
    await queryClient.invalidateQueries({ queryKey: chatKeys.rooms() });
    return response.data;
  }, [queryClient]);
}

export function useSendMessage(chatId: string | undefined) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (data: SendMessageData) => chatApi.messages.sendMessage(chatId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: chatKeys.messages(chatId ?? '') });
      queryClient.invalidateQueries({ queryKey: chatKeys.rooms() });
    },
    onError: (error) => console.error('Error sending message:', error),
  });

  return {
    sendMessage: (data: SendMessageData) => mutation.mutateAsync(data),
    isSendingMessage: mutation.isPending,
  };
}

export function useMarkMessagesAsRead() {
  const queryClient = useQueryClient();

  return useCallback(
    async (chatId: string) => {
      try {
        await chatApi.messages.markAsRead(chatId, {});
        await queryClient.invalidateQueries({ queryKey: chatKeys.rooms() });
      } catch (error) {
        console.error('Error marking messages as read:', error);
      }
    },
    [queryClient]
  );
}
