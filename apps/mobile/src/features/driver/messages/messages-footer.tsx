import { Lock } from "lucide-react-native";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useThemeColors } from "@/lib/theme-colors";

import { MessageComposer } from "./message-composer";

type MessagesFooterProps = {
  canSend: boolean;
  organizationName: string;
  onSend: (body: string) => void;
};

/** The composer while the load is open; a slim read-only bar once it is closed. */
export function MessagesFooter({
  canSend,
  organizationName,
  onSend,
}: MessagesFooterProps) {
  const colors = useThemeColors();

  if (!canSend) {
    return (
      <View className="bg-chip flex-row items-center justify-center gap-x-1.5 px-4 py-2.5">
        <Lock color={colors.mutedForeground} size={14} strokeWidth={2} />
        <AppText className="text-meta text-muted-foreground">
          Closed load · read-only
        </AppText>
      </View>
    );
  }

  return (
    <View className="border-border border-t px-4 pt-3 pb-3">
      <MessageComposer
        onSend={onSend}
        placeholder={`Message ${organizationName}`}
      />
    </View>
  );
}
