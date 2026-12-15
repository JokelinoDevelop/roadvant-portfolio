import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { formatTimeInZone } from "@/lib/date-formatting";
import { cn } from "@/lib/utils";

import type { DeliveryMessage } from "./messages.types";
import type { OutboxMessage } from "./send-message/use-message-outbox";

// Several brokers can post in one thread, so the role stays beside the name.
const ROLE_LABELS = { broker: "Dispatch", driver: "Driver" } as const;

type MessageBubbleProps = {
  message: DeliveryMessage;
  /** First of a run from one sender: names the sender. */
  startsGroup: boolean;
  /** Last of the run: shows when it was sent. */
  endsGroup: boolean;
  /** The newest own message the other side has read. */
  seen: boolean;
};

/** One message; own messages sit on the right without a name. */
export function MessageBubble({
  message,
  startsGroup,
  endsGroup,
  seen,
}: MessageBubbleProps) {
  const timeZone = useOrganizationTimeZone();
  const own = message.sentByMe;

  return (
    <li
      className={cn(
        "grid max-w-[85%] gap-1",
        own && "justify-self-end",
        startsGroup && "mt-2"
      )}
    >
      {startsGroup && !own ? (
        <div className="text-subtle-foreground flex items-baseline gap-1.5 text-xs">
          <span className="text-foreground font-medium">
            {message.sender.name}
          </span>
          <span>{ROLE_LABELS[message.senderRole]}</span>
        </div>
      ) : null}
      <p
        className={cn(
          "rounded-lg px-3 py-2 text-sm wrap-break-word whitespace-pre-wrap",
          own ? "bg-primary text-primary-foreground" : "bg-muted"
        )}
      >
        {message.body}
      </p>
      {endsGroup || seen ? (
        <span
          className={cn(
            "text-subtle-foreground text-xs tabular-nums",
            own && "justify-self-end"
          )}
        >
          {endsGroup ? (
            <time dateTime={message.createdAt}>
              {formatTimeInZone(message.createdAt, timeZone)}
            </time>
          ) : null}
          {endsGroup && seen ? " · " : null}
          {seen ? "Seen" : null}
        </span>
      ) : null}
    </li>
  );
}

type OutboxBubbleProps = {
  message: OutboxMessage;
  /** False once the delivery is closed, when a retry could only fail again. */
  canRetry: boolean;
  onRetry: (message: OutboxMessage) => void;
};

/** An own message the server has not confirmed: sending, or not sent. */
export function OutboxBubble({
  message,
  canRetry,
  onRetry,
}: OutboxBubbleProps) {
  const failed = message.status === "failed";

  return (
    <li className="grid max-w-[85%] gap-1 justify-self-end">
      <p
        className={cn(
          "bg-primary text-primary-foreground rounded-lg px-3 py-2 text-sm wrap-break-word whitespace-pre-wrap",
          !failed && "opacity-60"
        )}
      >
        {message.body}
      </p>
      {failed && canRetry ? (
        <button
          className="text-destructive-text justify-self-end text-xs font-medium underline-offset-4 hover:underline focus-visible:underline"
          onClick={() => onRetry(message)}
          type="button"
        >
          Not sent · Tap to retry
        </button>
      ) : (
        <span
          className={cn(
            "justify-self-end text-xs",
            failed ? "text-destructive-text" : "text-subtle-foreground"
          )}
        >
          {failed ? "Not sent" : "Sending…"}
        </span>
      )}
    </li>
  );
}
