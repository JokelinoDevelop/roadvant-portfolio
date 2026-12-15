import { useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useThemeColors } from "@/lib/theme-colors";

type MessagesHeaderProps = {
  /** From the thread; missing until it loads. */
  context: { organizationName: string; loadNumber: string } | undefined;
};

/**
 * Back, the broker's company and the load. There is no call button: the API
 * has no phone number for the broker.
 */
export function MessagesHeader({ context }: MessagesHeaderProps) {
  const router = useRouter();
  const colors = useThemeColors();

  return (
    <View className="border-border flex-row items-center gap-x-3 border-b px-4 pb-3">
      <Pressable
        accessibilityLabel="Back"
        accessibilityRole="button"
        hitSlop={6}
        onPress={() => router.back()}
        className="bg-chip h-11 w-11 items-center justify-center rounded-full active:opacity-70"
      >
        <ChevronLeft color={colors.foreground} size={22} strokeWidth={2} />
      </Pressable>
      <View className="min-w-0 flex-1">
        <AppText
          accessibilityRole="header"
          weight="semibold"
          numberOfLines={1}
          className="text-title"
        >
          {context?.organizationName ?? "Messages"}
        </AppText>
        {context ? (
          <AppText
            className="text-muted-foreground text-label"
            numberOfLines={1}
          >
            Load {context.loadNumber}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}
