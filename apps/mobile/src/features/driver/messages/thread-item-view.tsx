import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";

import { MessageBubble, OutboxBubble } from "./message-bubble";
import type { DriverMessage } from "./messages.types";
import type { ThreadItem } from "./thread-items";
import type { OutboxMessage } from "./use-message-outbox";

export type ScreenItem =
  | ThreadItem<DriverMessage>
  | { kind: "outbox"; key: string; message: OutboxMessage };

type ThreadItemViewProps = {
  item: ScreenItem;
  seenMessageId: string | null;
  canRetry: boolean;
  onRetry: (message: OutboxMessage) => void;
};

/** One row of the chat list: a day divider, a message or an unsent one. */
export function ThreadItemView({
  item,
  seenMessageId,
  canRetry,
  onRetry,
}: ThreadItemViewProps) {
  switch (item.kind) {
    case "day": {
      return (
        <View accessibilityRole="header" className="items-center pt-3 pb-1">
          <AppText
            weight="medium"
            className="text-caption text-muted-foreground"
          >
            {item.label}
          </AppText>
        </View>
      );
    }

    case "outbox": {
      return (
        <OutboxBubble
          message={item.message}
          canRetry={canRetry}
          onRetry={onRetry}
        />
      );
    }

    default: {
      return (
        <MessageBubble
          message={item.message}
          startsGroup={item.startsGroup}
          endsGroup={item.endsGroup}
          seen={item.message.id === seenMessageId}
        />
      );
    }
  }
}
