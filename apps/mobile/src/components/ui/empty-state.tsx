import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { useThemeColors } from "@/lib/theme-colors";

import { AppText } from "./app-text";
import { Illustration } from "./illustration";
import type { IllustrationName } from "./illustration";

/** Brand art for the common states; an icon where no illustration fits. */
type EmptyStateVisual =
  | { illustration: IllustrationName; icon?: never }
  | { icon: LucideIcon; illustration?: never };

type EmptyStateProps = EmptyStateVisual & {
  title: string;
  message: string;
  /** Recovery or next-step action, such as a retry button. */
  action?: ReactNode;
};

export function EmptyState({
  icon: Icon,
  illustration,
  title,
  message,
  action,
}: EmptyStateProps) {
  const colors = useThemeColors();

  return (
    <View className="items-center gap-y-3 px-6 py-16">
      {illustration ? <Illustration name={illustration} /> : null}
      {Icon ? (
        <View className="border-border bg-surface mb-1 h-14 w-14 items-center justify-center rounded-full border">
          <Icon color={colors.foreground} size={22} strokeWidth={1.8} />
        </View>
      ) : null}
      <AppText
        accessibilityRole="header"
        weight="semibold"
        className="text-section text-center"
      >
        {title}
      </AppText>
      <AppText className="text-body text-muted-foreground max-w-72 text-center">
        {message}
      </AppText>
      {action ? <View className="mt-3 w-full max-w-72">{action}</View> : null}
    </View>
  );
}
