import { notificationSentence } from "@roadvant/shared/notification-copy";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef } from "react";
import { toast } from "sonner";

import { needsAction } from "./notification-kinds";
import { notificationsQueries } from "./notifications.queries";
import type { Notification } from "./notifications.types";

/**
 * Toasts the newest notification when the unread count rises while the tab
 * is open, if it is one that needs someone (`needsAction`): at most one
 * toast per poll, however many arrived. The first count
 * after load only sets the baseline, so opening the app does not toast. A
 * notification already in the inbox or already announced is skipped, so a
 * count restored after a failed mark-read never toasts.
 */
export function useNewNotificationToast(
  organizationId: string,
  unreadCount: number | undefined,
  onView: (notification: Notification) => void
) {
  const queryClient = useQueryClient();
  const previousCount = useRef(unreadCount);
  const announcedIds = useRef(new Set<string>());

  function isKnown(notificationId: string) {
    const inbox = queryClient.getQueryData(
      notificationsQueries.inbox(organizationId).queryKey
    );

    return (
      announcedIds.current.has(notificationId) ||
      (inbox?.pages.some((page) =>
        page.data.some((item) => item.id === notificationId)
      ) ??
        false)
    );
  }

  const toastNewestUnread = useEffectEvent(async () => {
    try {
      const newest = await queryClient.fetchQuery(
        notificationsQueries.newestUnread(organizationId)
      );

      // Routine progress waits on its load; only what needs someone interrupts.
      if (newest && needsAction(newest.kind) && !isKnown(newest.id)) {
        announcedIds.current.add(newest.id);

        toast(notificationSentence(newest), {
          action: { label: "View", onClick: () => onView(newest) },
        });
      }
    } catch {
      // The bell's count already shows the new notification; the toast is
      // only a nudge, so a failed lookup is left to the next rise.
    }
  });

  useEffect(() => {
    const countBefore = previousCount.current;
    previousCount.current = unreadCount;

    if (
      countBefore !== undefined &&
      unreadCount !== undefined &&
      unreadCount > countBefore
    ) {
      void toastNewestUnread();
    }
  }, [unreadCount]);
}
