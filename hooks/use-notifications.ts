import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationApi, type CriticalAlert } from '@/lib/notifications-api';
import { useNotificationStore } from '@/stores/notification-store';
import type { Notification } from '@/types/notification';

/**
 * Notifications, replacing the server-data half of `stores/notification-store.ts`.
 *
 * The list is DERIVED, not stored: the critical alerts come from one endpoint and the user's
 * read/dismissed state from another, and a notification is "read" if the user's state names it.
 *
 * The id is built once, server-side (`critical-alerts/route.ts`), and used verbatim here. It used to
 * be re-assembled on this side as `${relatedId}-${type}`, which double-stamped the severity already
 * inside the stock ids and made the two sides easy to drift apart.
 */

export const notificationKeys = {
  all: ['notifications'] as const,
  alerts: () => [...notificationKeys.all, 'alerts'] as const,
  userState: () => [...notificationKeys.all, 'user-state'] as const,
};

export function useNotifications(enabled = true) {
  const queryClient = useQueryClient();
  const { showLoginPopup, setShowLoginPopup } = useNotificationStore();

  const userState = useQuery({
    queryKey: notificationKeys.userState(),
    queryFn: async () => {
      const response = await notificationApi.getUserNotificationState();
      return response.success && response.data ? response.data : null;
    },
    enabled,
    staleTime: 60 * 1000,
  });

  const alerts = useQuery({
    queryKey: notificationKeys.alerts(),
    queryFn: async () => {
      const response = await notificationApi.getCriticalAlerts();
      return response.success ? (response.alerts as CriticalAlert[]) : [];
    },
    enabled,
    staleTime: 60 * 1000,
  });

  const readIds = new Set(userState.data?.readNotifications ?? []);
  const dismissedIds = new Set(userState.data?.dismissedNotifications ?? []);

  const notifications: Notification[] = (alerts.data ?? []).map((alert) => ({
    id: alert.relatedId,
    type: alert.type,
    title: alert.title,
    message: alert.message,
    timestamp: new Date(alert.timestamp),
    read: readIds.has(alert.relatedId),
    actionUrl: alert.actionUrl,
    actionLabel: alert.actionLabel,
  }));

  const visibleNotifications = notifications.filter((n) => !dismissedIds.has(n.id));
  const unreadCount = visibleNotifications.filter((n) => !n.read).length;

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
    [queryClient]
  );

  /**
   * Both id lists are pruned to alerts that still exist before saving.
   *
   * Alerts are derived, so an id stops being generated as soon as its condition clears (a part is
   * restocked, an asset comes back online). Without this the arrays only ever grew: every alert any
   * user ever read stayed in their document forever.
   */
  const liveIds = new Set(notifications.map((n) => n.id));
  const prune = (ids: Iterable<string>) => [...new Set([...ids])].filter((id) => liveIds.has(id));

  const markAsRead = useMutation({
    mutationFn: async (id: string) => {
      await notificationApi.updateUserNotificationState({
        readNotifications: prune([...readIds, id]),
      });
    },
    onSuccess: invalidate,
    onError: (error) => console.error('Error saving read notification to server:', error),
  });

  const markAllAsRead = useMutation({
    mutationFn: async () => {
      await notificationApi.updateUserNotificationState({
        readNotifications: notifications.map((n) => n.id),
        lastDismissedAt: new Date(),
      });
    },
    onSuccess: () => {
      setShowLoginPopup(false);
      invalidate();
    },
    onError: (error) => console.error('Error saving mark all as read to server:', error),
  });

  /** Dismissal is persisted, so a row the user cleared stays cleared across reloads and devices. */
  const dismiss = useMutation({
    mutationFn: async (id: string) => {
      await notificationApi.updateUserNotificationState({
        dismissedNotifications: prune([...dismissedIds, id]),
      });
    },
    onSuccess: invalidate,
    onError: (error) => console.error('Error dismissing notification:', error),
  });

  /**
   * The popup shows when unread critical or warning alerts exist and the user has not closed it in
   * this session.
   *
   * It used to also require a stored `dismissedPopup` flag to be false — but `markAllAsRead` set
   * that flag true and NOTHING ever set it back, so the first "Mark all as read" killed the login
   * popup permanently for that account. The flag is gone: "already dealt with" is exactly what an
   * unread count of zero means, and a genuinely new alert arrives unread and shows again.
   */
  const hasCriticalUnread = visibleNotifications.some(
    (n) => !n.read && (n.type === 'critical' || n.type === 'warning')
  );
  const shouldShowPopup = hasCriticalUnread && showLoginPopup;

  return {
    notifications: visibleNotifications,
    unreadCount,
    removeNotification: (id: string) => dismiss.mutateAsync(id),
    showLoginPopup: shouldShowPopup,
    setShowLoginPopup,
    markAsRead: (id: string) => markAsRead.mutateAsync(id),
    markAllAsRead: () => markAllAsRead.mutateAsync(),
    /** Kept for call-site compatibility: the queries load themselves, this just revalidates. */
    loadCriticalNotifications: invalidate,
  };
}
