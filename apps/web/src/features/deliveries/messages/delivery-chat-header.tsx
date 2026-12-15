import { useInfiniteQuery } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { DeliveryDetail } from "../deliveries.types";
import { messagesQueries } from "./messages.queries";

type DeliveryChatHeaderProps = {
  delivery: DeliveryDetail;
  organizationId: string;
  /** The heading element: a sheet title, or a plain heading when docked. */
  renderTitle: (title: string) => ReactNode;
  /** The supporting line under the heading. */
  renderDescription: (description: string) => ReactNode;
  /** Trailing controls after the call button, such as close. */
  actions?: ReactNode;
};

/**
 * Who the chat is with: the driver from the thread's context (the detail
 * until the thread loads), the load, and a call button when the driver has a
 * phone number on file.
 */
export function DeliveryChatHeader({
  delivery,
  organizationId,
  renderTitle,
  renderDescription,
  actions,
}: DeliveryChatHeaderProps) {
  const { data: context } = useInfiniteQuery({
    ...messagesQueries.thread(organizationId, delivery.id),
    select: (thread) => thread.pages[0]?.context,
  });

  const request =
    delivery.currentRequest?.state === "accepted"
      ? delivery.currentRequest
      : null;

  const driverName = context ? context.driverName : request?.driverName;
  const loadNumber = context?.loadNumber ?? delivery.loadNumber;
  const phone = request?.driverPhone;

  return (
    <div className="flex items-start gap-2">
      <div className="grid min-w-0 flex-1 gap-0.5">
        {renderTitle(driverName ?? "Messages")}
        {renderDescription(
          driverName
            ? `Load ${loadNumber} · Driver`
            : `Load ${loadNumber} · No driver yet. The next driver sees the whole conversation.`
        )}
      </div>
      {phone && driverName ? (
        <a
          aria-label={`Call ${driverName}`}
          className={cn(buttonVariants({ size: "icon-sm", variant: "ghost" }))}
          href={`tel:${phone}`}
        >
          <Phone aria-hidden="true" />
        </a>
      ) : null}
      {actions}
    </div>
  );
}
