import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { cn } from "@/lib/utils";

import type { DriverMessage } from "./messages.types";
import type { OutboxMessage } from "./use-message-outbox";

/** Clock time in the phone's zone, which needs no label. */
const messageTimeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

type MessageBubbleProps = {
  message: DriverMessage;
  /** First of a run from one sender: names the sender. */
  startsGroup: boolean;
  /** Last of the run: shows when it was sent. */
  endsGroup: boolean;
  /** The newest own message the broker has read. */
  seen: boolean;
};

/** One message; the side says who sent it, so there is no role label. */
export function MessageBubble({
  message,
  startsGroup,
  endsGroup,
  seen,
}: MessageBubbleProps) {
  const own = message.sentByMe;

  const footer = [
    endsGroup ? messageTimeFormatter.format(new Date(message.createdAt)) : null,
    seen ? "Seen" : null,
  ].filter(Boolean);

  return (
    <View
      className={cn(
        "max-w-[85%] gap-y-1",
        own ? "self-end" : "self-start",
        startsGroup && "mt-2"
      )}
    >
      {startsGroup && !own ? (
        <AppText weight="medium" className="text-caption text-muted-foreground">
          {message.sender.name}
        </AppText>
      ) : null}
      <View
        className={cn(
          "rounded-panel px-3.5 py-2.5",
          own ? "bg-primary" : "bg-chip"
        )}
      >
        <AppText
          selectable
          className={cn("text-body", own && "text-primary-foreground")}
        >
          {message.body}
        </AppText>
      </View>
      {footer.length > 0 ? (
        <AppText
          tabular
          className={cn(
            "text-caption text-muted-foreground",
            own && "text-right"
          )}
        >
          {footer.join(" · ")}
        </AppText>
      ) : null}
    </View>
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
    <View className="max-w-[85%] gap-y-1 self-end">
      <View
        className={cn(
          "bg-primary rounded-panel px-3.5 py-2.5",
          !failed && "opacity-60"
        )}
      >
        <AppText selectable className="text-body text-primary-foreground">
          {message.body}
        </AppText>
      </View>
      {failed && canRetry ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Not sent. Tap to retry"
          onPress={() => onRetry(message)}
          className="min-h-11 justify-center self-end active:opacity-70"
        >
          <AppText weight="medium" className="text-caption text-destructive">
            Not sent · Tap to retry
          </AppText>
        </Pressable>
      ) : (
        <AppText
          className={cn(
            "text-caption text-right",
            failed ? "text-destructive" : "text-muted-foreground"
          )}
        >
          {failed ? "Not sent" : "Sending…"}
        </AppText>
      )}
    </View>
  );
}
