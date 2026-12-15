import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { MessageSquare } from "lucide-react";

import type { DeliveryListSearch } from "../shared/delivery-list-search";
import { messagesQueries } from "./messages.queries";

type UnreadMessagesBadgeProps = {
  organizationId: string;
  deliveryId: string;
  /** The list's URL state, kept for the way back from the delivery. */
  search: DeliveryListSearch;
};

/**
 * A list row's unread driver messages, linking to the delivery with its chat
 * open; nothing when all are read.
 */
export function UnreadMessagesBadge({
  organizationId,
  deliveryId,
  search,
}: UnreadMessagesBadgeProps) {
  const { data: unreadCount = 0 } = useQuery({
    ...messagesQueries.unread(organizationId),
    select: (counts) => counts.get(deliveryId) ?? 0,
  });

  if (unreadCount === 0) {
    return null;
  }

  return (
    <Link
      aria-label={`${unreadCount} unread ${unreadCount === 1 ? "message" : "messages"}, open chat`}
      className="text-primary-text inline-flex w-fit shrink-0 items-center gap-0.5 text-xs font-medium tabular-nums underline-offset-4 hover:underline focus-visible:underline"
      params={{ id: deliveryId }}
      search={{ ...search, chat: true }}
      to="/deliveries/$id"
    >
      <MessageSquare aria-hidden="true" className="size-3" />
      {unreadCount} new
    </Link>
  );
}
