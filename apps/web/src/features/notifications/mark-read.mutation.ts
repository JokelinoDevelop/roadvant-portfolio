import { Notifications } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { InfiniteData } from "@tanstack/react-query";
import { toast } from "sonner";

import { notificationsKeys } from "./notifications.queries";
import type { Notification, NotificationsPage } from "./notifications.types";

/**
 * Marks one notification read. The inbox and the count change at once and
 * are restored if the server refuses; repeating it is harmless.
 */
export function useMarkNotificationRead(organizationId: string) {
  const queryClient = useQueryClient();
  const inboxKey = notificationsKeys.inbox(organizationId);
  const countKey = notificationsKeys.unreadCount(organizationId);

  return useMutation({
    mutationFn: async (notification: Notification) => {
      await Notifications.markRead({
        path: { id: notification.id },
        throwOnError: true,
      });
    },
    onMutate: async (notification) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: inboxKey }),
        queryClient.cancelQueries({ queryKey: countKey }),
      ]);

      const inboxBefore =
        queryClient.getQueryData<InfiniteData<NotificationsPage>>(inboxKey);

      const countBefore = queryClient.getQueryData<number>(countKey);

      if (notification.readAt !== null) {
        return { inboxBefore, countBefore };
      }

      const readAt = new Date().toISOString();

      queryClient.setQueryData<InfiniteData<NotificationsPage>>(
        inboxKey,
        (inbox) =>
          inbox && {
            ...inbox,
            pages: inbox.pages.map((page) => ({
              ...page,
              data: page.data.map((item) =>
                item.id === notification.id ? { ...item, readAt } : item
              ),
            })),
          }
      );

      queryClient.setQueryData<number>(
        countKey,
        (count) => count && Math.max(0, count - 1)
      );

      return { inboxBefore, countBefore };
    },
    onError: (error, _notification, snapshot) => {
      queryClient.setQueryData(inboxKey, snapshot?.inboxBefore);
      queryClient.setQueryData(countKey, snapshot?.countBefore);
      toast.error(`Couldn't mark the notification as read: ${error.message}`);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: inboxKey }),
        queryClient.invalidateQueries({ queryKey: countKey }),
        // Each load's own badge and card count the same notifications.
        queryClient.invalidateQueries({
          queryKey: notificationsKeys.unreadByDelivery(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: notificationsKeys.deliveries(organizationId),
        }),
      ]),
  });
}
