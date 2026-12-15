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
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { useMarkDeliveryNotificationsRead } from "./mark-delivery-read.mutation";
import { useMarkNotificationRead } from "./mark-read.mutation";
import { notificationAnchor } from "./notification-anchor";
import { NotificationItem } from "./notification-item";
import { needsAction } from "./notification-kinds";
import { notificationsQueries } from "./notifications.queries";
import type { Notification } from "./notifications.types";

type DeliveryUpdatesProps = {
  organizationId: string;
  deliveryId: string;
  loadNumber: string;
};

/**
 * What is new on one load, where the load is: a count of the signed-in
 * user's unread notifications about it, opening the list of them. Nothing
 * while there is none, so a quiet load stays quiet.
 */
export function DeliveryUpdates({
  organizationId,
  deliveryId,
  loadNumber,
}: DeliveryUpdatesProps) {
  const [open, setOpen] = useState(false);

  const { data: load } = useQuery({
    ...notificationsQueries.unreadByDelivery(organizationId),
    select: (loads) => loads.find((item) => item.deliveryId === deliveryId),
  });

  const unread = load?.count ?? 0;
  const waiting = load ? needsAction(load.headline.kind) : false;

  // Stays while open, so reading the last one does not close the card.
  if (unread === 0 && !open) {
    return null;
  }

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        render={
          <button
            aria-label={`${unread} new ${unread === 1 ? "update" : "updates"} on ${loadNumber}`}
            className={cn(
              "focus-visible:ring-ring/50 inline-flex h-5 w-fit shrink-0 cursor-pointer items-center gap-1 rounded-md px-1 text-xs font-medium tabular-nums transition-colors outline-none focus-visible:ring-2",
              // Amber only while something on the load waits on the office.
              waiting
                ? "text-warning-text hover:bg-warning-soft aria-expanded:bg-warning-soft"
                : "text-muted-foreground hover:bg-muted hover:text-foreground aria-expanded:bg-muted"
            )}
            type="button"
          />
        }
      >
        <Bell aria-hidden="true" className="size-3" />
        {unread}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(26rem,calc(100vw-2rem))]">
        <DeliveryUpdatesList
          deliveryId={deliveryId}
          loadNumber={loadNumber}
          onClose={() => setOpen(false)}
          organizationId={organizationId}
          unread={unread}
        />
      </PopoverContent>
    </Popover>
  );
}

type DeliveryUpdatesListProps = DeliveryUpdatesProps & {
  unread: number;
  onClose: () => void;
};

function DeliveryUpdatesList({
  organizationId,
  deliveryId,
  loadNumber,
  unread,
  onClose,
}: DeliveryUpdatesListProps) {
  const navigate = useNavigate();

  const updates = useQuery(
    notificationsQueries.delivery(organizationId, deliveryId)
  );

  const { mutate: markRead } = useMarkNotificationRead(organizationId);

  const markAllRead = useMarkDeliveryNotificationsRead(organizationId);

  function openUpdate(notification: Notification) {
    onClose();

    if (notification.readAt === null) {
      markRead(notification);
    }

    void navigate({
      hash: notificationAnchor(notification),
      params: { id: deliveryId },
      to: "/deliveries/$id",
    });
  }

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 px-2 pb-1.5">
        <h2 className="text-sm font-medium">
          Updates on <span className="font-mono">{loadNumber}</span>
        </h2>
        <Button
          disabled={unread === 0 || markAllRead.isPending}
          onClick={() => markAllRead.mutate(deliveryId)}
          size="sm"
          variant="ghost"
        >
          Mark as read
        </Button>
      </div>
      {updates.isPending ? (
        <div aria-label="Loading updates" className="space-y-2 p-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : null}
      {updates.isError ? (
        <p className="text-muted-foreground px-2 py-4 text-center text-sm">
          Couldn’t load the updates.{" "}
          <Button onClick={() => updates.refetch()} size="xs" variant="link">
            Try again
          </Button>
        </p>
      ) : null}
      {updates.data ? (
        <ul className="flex max-h-[min(24rem,60vh)] flex-col overflow-y-auto">
          {updates.data.map((notification) => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              onMarkRead={(item) => markRead(item)}
              onSelect={openUpdate}
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
