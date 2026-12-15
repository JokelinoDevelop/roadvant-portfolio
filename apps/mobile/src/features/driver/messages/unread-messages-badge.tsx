import { MessageSquare } from "lucide-react-native";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useThemeColors } from "@/lib/theme-colors";

import { useUnreadMessageCount } from "./use-unread-message-count";

type UnreadMessagesBadgeProps = { requestId: string };

/** A delivery's unread broker messages, for list rows; nothing when all are read. */
export function UnreadMessagesBadge({ requestId }: UnreadMessagesBadgeProps) {
  const colors = useThemeColors();
  const unreadCount = useUnreadMessageCount(requestId);

  if (unreadCount === 0) {
    return null;
  }

  return (
    <View
      accessible
      accessibilityLabel={`${unreadCount} unread ${unreadCount === 1 ? "message" : "messages"}`}
      className="bg-primary flex-row items-center gap-x-1 rounded-full px-2 py-0.5"
    >
      <MessageSquare
        color={colors.primaryForeground}
        size={12}
        strokeWidth={2.5}
      />
      <AppText
        tabular
        weight="semibold"
        className="text-caption text-primary-foreground"
      >
        {unreadCount}
      </AppText>
    </View>
  );
}
