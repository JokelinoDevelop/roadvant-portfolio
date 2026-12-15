import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { MessageSquare } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";

import { messagesQueries } from "./messages.queries";

type DeliveryMessagesButtonProps = {
  deliveryId: string;
  organizationId: string;
  /** "Message driver" on the header, "Message" beside the driver. */
  label: string;
};

/** Opens the delivery's chat; the badge counts the driver's unread messages. */
export function DeliveryMessagesButton({
  deliveryId,
  organizationId,
  label,
}: DeliveryMessagesButtonProps) {
  const { data: unreadCount = 0 } = useQuery({
    ...messagesQueries.unread(organizationId),
    select: (counts) => counts.get(deliveryId) ?? 0,
  });

  return (
    <Link
      aria-label={
        unreadCount > 0 ? `${label}, ${unreadCount} unread` : undefined
      }
      className={buttonVariants({ variant: "ghost" })}
      from="/deliveries/$id"
      search={(previous) => ({ ...previous, chat: true })}
      to="."
    >
      <MessageSquare aria-hidden="true" />
      {label}
      {unreadCount > 0 ? <Badge variant="count">{unreadCount}</Badge> : null}
    </Link>
  );
}
