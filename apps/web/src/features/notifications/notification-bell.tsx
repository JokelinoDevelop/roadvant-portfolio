import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { authQueries } from "@/features/auth/auth.queries";
import { useChangeCount } from "@/hooks/use-change-count";
import { cn } from "@/lib/utils";

import { useMarkNotificationRead } from "./mark-read.mutation";
import { notificationAnchor } from "./notification-anchor";
import { NotificationList } from "./notification-list";
import { notificationsQueries } from "./notifications.queries";
import type { Notification } from "./notifications.types";
import { useNewNotificationToast } from "./use-new-notification-toast";

/** The inbox bell in every page's top bar; hidden without an organization. */
export function NotificationBell() {
  const { data: organizationId } = useQuery({
    ...authQueries.session(),
    enabled: false,
    select: (session) => session.data?.session.activeOrganizationId ?? null,
  });

  if (!organizationId) {
    return null;
  }

  // A new organization starts a fresh bell, so its count is a new baseline.
  return (
    <OrganizationNotificationBell
      key={organizationId}
      organizationId={organizationId}
    />
  );
}

type OrganizationNotificationBellProps = { organizationId: string };

function OrganizationNotificationBell({
  organizationId,
}: OrganizationNotificationBellProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const { data: unreadCount } = useQuery(
    notificationsQueries.unreadCount(organizationId)
  );

  const markRead = useMarkNotificationRead(organizationId);

  function openNotification(notification: Notification) {
    setOpen(false);

    if (notification.readAt === null) {
      markRead.mutate(notification);
    }

    if (notification.deliveryId) {
      void navigate({
        to: "/deliveries/$id",
        params: { id: notification.deliveryId },
        hash: notificationAnchor(notification),
      });
    }
  }

  useNewNotificationToast(organizationId, unreadCount, openNotification);

  const count = unreadCount ?? 0;
  // A count that moves while the page is open pops once, so it is noticed.
  const changes = useChangeCount(unreadCount);

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        render={
          <Button
            aria-label={
              count > 0 ? `Notifications, ${count} unread` : "Notifications"
            }
            className="relative"
            size="icon"
            variant="ghost"
          />
        }
      >
        <Bell aria-hidden="true" />
        {count > 0 ? (
          <span
            aria-hidden="true"
            className={cn(
              "bg-info-soft text-info-ink ring-muted text-2xs absolute top-0 left-5 inline-grid h-4 min-w-4 place-items-center rounded-full px-1 font-semibold tabular-nums ring-2",
              changes > 0 && "motion-safe:animate-pop"
            )}
            key={changes}
          >
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(26rem,calc(100vw-2rem))]">
        <NotificationList
          onClose={() => setOpen(false)}
          onSelect={openNotification}
          organizationId={organizationId}
          unreadCount={count}
        />
      </PopoverContent>
    </Popover>
  );
}
