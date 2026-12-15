import { Notifications } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { InfiniteData } from "@tanstack/react-query";
import { toast } from "sonner";

import { notificationsKeys } from "./notifications.queries";
import type { NotificationsPage, UnreadLoad } from "./notifications.types";

/**
 * Marks the signed-in user's unread notifications about one delivery read.
 * The bell, its count and the load's badge change at once; if the server
 * refuses they are read again from it.
 */
export function useMarkDeliveryNotificationsRead(organizationId: string) {
  const queryClient = useQueryClient();
  const loadsKey = notificationsKeys.unreadByDelivery(organizationId);
  const countKey = notificationsKeys.unreadCount(organizationId);
  const inboxKey = notificationsKeys.inbox(organizationId);

  return useMutation({
    mutationFn: async (deliveryId: string) => {
      await Notifications.markAllRead({
        query: { deliveryId },
        throwOnError: true,
      });
    },
    onMutate: async (deliveryId) => {
      await queryClient.cancelQueries({
        queryKey: notificationsKeys.organization(organizationId),
      });

      const cleared =
        queryClient
          .getQueryData<UnreadLoad[]>(loadsKey)
          ?.find((load) => load.deliveryId === deliveryId)?.count ?? 0;

      queryClient.setQueryData<UnreadLoad[]>(loadsKey, (loads) =>
        loads?.filter((load) => load.deliveryId !== deliveryId)
      );

      queryClient.setQueryData<number>(
        countKey,
        (count) => count && Math.max(0, count - cleared)
      );

      const readAt = new Date().toISOString();

      queryClient.setQueryData<InfiniteData<NotificationsPage>>(
        inboxKey,
        (inbox) =>
          inbox && {
            ...inbox,
            pages: inbox.pages.map((page) => ({
              ...page,
              data: page.data.map((item) =>
                item.deliveryId === deliveryId
                  ? { ...item, readAt: item.readAt ?? readAt }
                  : item
              ),
            })),
          }
      );
    },
    onError: (error) => {
      toast.error(`Couldn't mark the updates as read: ${error.message}`);
    },
    // The bell, its count and every load's badge read the same rows.
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: notificationsKeys.organization(organizationId),
      }),
  });
}
