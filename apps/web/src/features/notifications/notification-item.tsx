import { notificationSentence } from "@roadvant/shared/notification-copy";
import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { useNow } from "@/hooks/use-now";
import { formatCompactAge } from "@/lib/compact-age";
import { formatDateTimeInZone } from "@/lib/date-formatting";
import { cn } from "@/lib/utils";

import { NotificationIcon } from "./notification-icon";
import type { Notification } from "./notifications.types";

type NotificationRowProps = {
  /** The notification the row reads out and opens. */
  notification: Notification;
  unread: boolean;
  /** How many more unread ones the row stands for, on the same load. */
  more?: number;
  onSelect: () => void;
  /** Marks what the row stands for read without opening it. */
  onMarkRead?: () => void;
  markReadLabel?: string;
};

/**
 * One line of the bell or of a load's updates: what happened, how long ago,
 * and whether it is still unread. Pointing at an unread line offers to mark
 * it read without leaving the page.
 */
export function NotificationRow({
  notification,
  unread,
  more = 0,
  onSelect,
  onMarkRead,
  markReadLabel = "Mark as read",
}: NotificationRowProps) {
  const now = useNow(60_000);
  const timeZone = useOrganizationTimeZone();
  const exactTime = formatDateTimeInZone(notification.createdAt, timeZone);
  const canMarkRead = unread && onMarkRead !== undefined;

  return (
    <li className="group/row relative">
      <button
        className="hover:bg-muted focus-visible:bg-muted flex w-full cursor-pointer items-start gap-3 rounded-lg px-2 py-2.5 text-left outline-none"
        onClick={onSelect}
        type="button"
      >
        <NotificationIcon kind={notification.kind} quiet={!unread} />
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span
            className={cn(
              "text-sm text-pretty",
              unread ? "text-foreground font-medium" : "text-muted-foreground"
            )}
          >
            {notificationSentence(notification)}
          </span>
          <span className="text-subtle-foreground flex items-center gap-1.5 text-xs">
            <time
              className="tabular-nums"
              dateTime={notification.createdAt}
              title={exactTime}
            >
              {now === null
                ? exactTime
                : formatCompactAge(notification.createdAt, now, timeZone)}
            </time>
            {more > 0 ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{more} more on this load</span>
              </>
            ) : null}
          </span>
        </span>
        <RowMark hidesOnHover={canMarkRead} unread={unread} />
      </button>
      {canMarkRead ? (
        <button
          aria-label={markReadLabel}
          className="bg-popover text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 invisible absolute top-2.5 right-2 inline-grid size-7 cursor-pointer place-items-center rounded-md border shadow-xs outline-none group-focus-within/row:visible group-hover/row:visible focus-visible:ring-2"
          onClick={onMarkRead}
          title={markReadLabel}
          type="button"
        >
          <Check aria-hidden="true" className="size-3.5" />
        </button>
      ) : null}
    </li>
  );
}

type RowMarkProps = {
  unread: boolean;
  /** Makes room for the mark-as-read button while the row is pointed at. */
  hidesOnHover: boolean;
};

/** The dot that says a line is unread; read lines keep its room, so text never shifts. */
function RowMark({ unread, hidesOnHover }: RowMarkProps) {
  return (
    <span
      className={cn(
        "mt-1.5 inline-grid w-7 shrink-0 justify-items-end pr-1",
        hidesOnHover &&
          "group-focus-within/row:invisible group-hover/row:invisible"
      )}
    >
      {unread ? (
        <>
          <span aria-hidden="true" className="bg-primary size-2 rounded-full" />
          <span className="sr-only">Unread</span>
        </>
      ) : null}
    </span>
  );
}

type NotificationItemProps = {
  notification: Notification;
  onSelect: (notification: Notification) => void;
  onMarkRead?: (notification: Notification) => void;
};

/** A single notification as a line. */
export function NotificationItem({
  notification,
  onSelect,
  onMarkRead,
}: NotificationItemProps) {
  return (
    <NotificationRow
      notification={notification}
      onMarkRead={onMarkRead ? () => onMarkRead(notification) : undefined}
      onSelect={() => onSelect(notification)}
      unread={notification.readAt === null}
    />
  );
}

type NotificationSectionProps = {
  title: string;
  /** How many lines the section holds, when that says something. */
  count?: number;
  children: ReactNode;
};

/** A titled run of lines; the title stays in view while its lines scroll. */
export function NotificationSection({
  title,
  count,
  children,
}: NotificationSectionProps) {
  return (
    <section>
      <h3 className="bg-popover text-subtle-foreground sticky top-0 z-[1] flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium">
        {title}
        {count === undefined ? null : (
          <span className="tabular-nums">{count}</span>
        )}
      </h3>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}
