import { Notifications } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { InfiniteData } from "@tanstack/react-query";
import { toast } from "sonner";

import { notificationsKeys } from "./notifications.queries";
import type { NotificationsPage } from "./notifications.types";

/**
 * Marks every unread notification in the active organization read, clearing
 * the count at once and restoring it if the server refuses.
 */
export function useMarkAllNotificationsRead(organizationId: string) {
  const queryClient = useQueryClient();
  const inboxKey = notificationsKeys.inbox(organizationId);
  const countKey = notificationsKeys.unreadCount(organizationId);

  return useMutation({
    mutationFn: async () => {
      await Notifications.markAllRead({ throwOnError: true });
    },
    onMutate: async () => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: inboxKey }),
        queryClient.cancelQueries({ queryKey: countKey }),
      ]);

      const inboxBefore =
        queryClient.getQueryData<InfiniteData<NotificationsPage>>(inboxKey);

      const countBefore = queryClient.getQueryData<number>(countKey);
      const readAt = new Date().toISOString();

      queryClient.setQueryData<InfiniteData<NotificationsPage>>(
        inboxKey,
        (inbox) =>
          inbox && {
            ...inbox,
            pages: inbox.pages.map((page) => ({
              ...page,
              data: page.data.map((item) => ({
                ...item,
                readAt: item.readAt ?? readAt,
              })),
            })),
          }
      );

      queryClient.setQueryData<number>(countKey, 0);

      return { inboxBefore, countBefore };
    },
    onError: (error, _variables, snapshot) => {
      queryClient.setQueryData(inboxKey, snapshot?.inboxBefore);
      queryClient.setQueryData(countKey, snapshot?.countBefore);
      toast.error(`Couldn't mark notifications as read: ${error.message}`);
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
