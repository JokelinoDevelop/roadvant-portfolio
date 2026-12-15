import type { LucideIcon } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useThemeColors } from "@/lib/theme-colors";

type FloatingIconButtonProps = {
  icon: LucideIcon;
  accessibilityLabel: string;
  onPress: () => void;
  /** A count on the button's corner, such as unread messages; hidden at 0. */
  badgeCount?: number;
};

/** Round glass button floating over the map. */
export function FloatingIconButton({
  icon: Icon,
  accessibilityLabel,
  onPress,
  badgeCount = 0,
}: FloatingIconButtonProps) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      className="border-border bg-surface/90 shadow-float h-11 w-11 items-center justify-center rounded-full border active:opacity-70"
    >
      <Icon color={colors.foreground} size={20} strokeWidth={2} />
      {badgeCount > 0 ? (
        <View
          importantForAccessibility="no-hide-descendants"
          className="bg-primary absolute -top-1 -right-1 h-5 min-w-5 items-center justify-center rounded-full px-1"
        >
          <AppText
            tabular
            weight="semibold"
            className="text-caption text-primary-foreground"
          >
            {badgeCount}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}
