import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCheck, Settings2 } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  boardDayLabel,
  localDay,
} from "@/features/deliveries/shared/board-days";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { useNow } from "@/hooks/use-now";

import { useMarkAllNotificationsRead } from "./mark-all-read.mutation";
import { useMarkDeliveryNotificationsRead } from "./mark-delivery-read.mutation";
import { useMarkNotificationRead } from "./mark-read.mutation";
import {
  NotificationItem,
  NotificationRow,
  NotificationSection,
} from "./notification-item";
import { needsAction } from "./notification-kinds";
import { notificationsQueries } from "./notifications.queries";
import type { Notification, UnreadLoad } from "./notifications.types";

/** What the bell lists: the loads with something new, or everything by day. */
type InboxView = "unread" | "all";

type NotificationListProps = {
  organizationId: string;
  unreadCount: number;
  onSelect: (notification: Notification) => void;
  /** Closes the bell, for the links that leave it. */
  onClose: () => void;
};

/**
 * The inbox inside the bell. It opens on what is new, one line per load with
 * the loads that wait on the office first, so a busy load is one line and
 * not twenty; "All" is every notification by day, read ones included.
 */
export function NotificationList({
  organizationId,
  unreadCount,
  onSelect,
  onClose,
}: NotificationListProps) {
  const [view, setView] = useState<InboxView>("unread");
  const markAllRead = useMarkAllNotificationsRead(organizationId);

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2 pl-2">
        <h2 className="text-base font-semibold">Notifications</h2>
        <ToggleGroup
          aria-label="Show"
          onValueChange={([next]) => {
            if (next === "unread" || next === "all") {
              setView(next);
            }
          }}
          size="sm"
          value={[view]}
          variant="segmented"
        >
          <ToggleGroupItem value="unread">
            New
            {unreadCount > 0 ? (
              <span className="text-muted-foreground tabular-nums">
                {unreadCount}
              </span>
            ) : null}
          </ToggleGroupItem>
          <ToggleGroupItem value="all">All</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="h-[min(30rem,60vh)] overflow-y-auto">
        {view === "unread" ? (
          <UnreadLoads onSelect={onSelect} organizationId={organizationId} />
        ) : (
          <AllNotifications
            onSelect={onSelect}
            organizationId={organizationId}
          />
        )}
      </div>
      <div className="flex items-center justify-between gap-2 border-t pt-2">
        <Button
          disabled={unreadCount === 0 || markAllRead.isPending}
          onClick={() => markAllRead.mutate()}
          size="sm"
          variant="ghost"
        >
          <CheckCheck aria-hidden="true" data-icon="inline-start" />
          Mark all as read
        </Button>
        <Button
          nativeButton={false}
          render={
            <Link
              onClick={onClose}
              search={{ section: "notifications" }}
              to="/settings"
            />
          }
          size="sm"
          variant="ghost"
        >
          <Settings2 aria-hidden="true" data-icon="inline-start" />
          Settings
        </Button>
      </div>
    </div>
  );
}

type InboxProps = {
  organizationId: string;
  onSelect: (notification: Notification) => void;
};

/** The loads with unread notifications: those waiting on the office, then the rest. */
function UnreadLoads({ organizationId, onSelect }: InboxProps) {
  const loads = useQuery(notificationsQueries.unreadByDelivery(organizationId));
  const markLoadRead = useMarkDeliveryNotificationsRead(organizationId);

  if (loads.isPending) {
    return <InboxSkeleton />;
  }

  if (loads.isError) {
    return <InboxError onRetry={() => loads.refetch()} />;
  }

  if (loads.data.length === 0) {
    return (
      <InboxEmpty>
        <EmptyState illustration="all-on-track" title="You're all caught up." />
      </InboxEmpty>
    );
  }

  const waiting = loads.data.filter((load) => needsAction(load.headline.kind));
  const rest = loads.data.filter((load) => !needsAction(load.headline.kind));

  function rows(section: UnreadLoad[]) {
    return section.map((load) => (
      <NotificationRow
        key={load.deliveryId}
        markReadLabel={`Mark everything on ${load.headline.payload.loadNumber} as read`}
        more={load.count - 1}
        notification={load.headline}
        onMarkRead={() => markLoadRead.mutate(load.deliveryId)}
        onSelect={() => onSelect(load.headline)}
        unread
      />
    ));
  }

  return (
    <>
      {waiting.length > 0 ? (
        <NotificationSection count={waiting.length} title="Needs you">
          {rows(waiting)}
        </NotificationSection>
      ) : null}
      {rest.length > 0 ? (
        <NotificationSection count={rest.length} title="Updates">
          {rows(rest)}
        </NotificationSection>
      ) : null}
    </>
  );
}

/** Every notification, newest first under its day; older pages on request. */
function AllNotifications({ organizationId, onSelect }: InboxProps) {
  const now = useNow(60_000);
  const timeZone = useOrganizationTimeZone();
  const inbox = useInfiniteQuery(notificationsQueries.inbox(organizationId));
  const markRead = useMarkNotificationRead(organizationId);
  const notifications = inbox.data?.pages.flatMap((page) => page.data) ?? [];

  if (inbox.isPending) {
    return <InboxSkeleton />;
  }

  if (inbox.isError && notifications.length === 0) {
    return <InboxError onRetry={() => inbox.refetch()} />;
  }

  if (notifications.length === 0) {
    return (
      <InboxEmpty>
        <EmptyState illustration="all-on-track" title="Nothing here yet." />
      </InboxEmpty>
    );
  }

  const days = Map.groupBy(notifications, (notification) =>
    localDay(Date.parse(notification.createdAt), timeZone)
  );

  return (
    <>
      {[...days].map(([day, items]) => (
        <NotificationSection
          key={day}
          title={boardDayLabel(day, now, timeZone)}
        >
          {items.map((notification) => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              onMarkRead={(item) => markRead.mutate(item)}
              onSelect={onSelect}
            />
          ))}
        </NotificationSection>
      ))}
      {inbox.hasNextPage ? (
        <Button
          className="mt-1 w-full"
          disabled={inbox.isFetchingNextPage}
          onClick={() => inbox.fetchNextPage()}
          size="sm"
          variant="ghost"
        >
          {inbox.isFetchingNextPage ? "Loading…" : "Show older"}
        </Button>
      ) : null}
    </>
  );
}

function InboxSkeleton() {
  return (
    <div aria-label="Loading notifications" className="grid gap-1 p-2">
      {[0, 1, 2, 3, 4].map((row) => (
        <div className="flex items-start gap-3 py-1.5" key={row}>
          <Skeleton className="size-8" />
          <div className="grid flex-1 gap-1.5">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-3 w-16" />
          </div>
        </div>
      ))}
    </div>
  );
}

function InboxError({ onRetry }: { onRetry: () => void }) {
  return (
    <InboxEmpty>
      <p className="text-muted-foreground text-sm">
        Couldn’t load notifications.
      </p>
      <Button onClick={onRetry} size="sm" variant="outline">
        Try again
      </Button>
    </InboxEmpty>
  );
}

/** Centres what the list says when it has no lines. */
function InboxEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
      {children}
    </div>
  );
}
