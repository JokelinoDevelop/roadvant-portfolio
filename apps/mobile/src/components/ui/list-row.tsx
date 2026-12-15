import { ChevronRight } from "lucide-react-native";
import type { ReactNode } from "react";
import type { PressableProps } from "react-native";
import { Pressable, View } from "react-native";

import { useThemeColors } from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

import { AppText } from "./app-text";

/** Where a row sits in its group: groups round their outer corners and divide rows with hairlines. */
export type ListRowPosition = "only" | "first" | "middle" | "last";

export function listRowPosition(index: number, count: number): ListRowPosition {
  if (count === 1) {
    return "only";
  }

  if (index === 0) {
    return "first";
  }

  return index === count - 1 ? "last" : "middle";
}

type ListRowProps = Omit<PressableProps, "children"> & {
  title: string;
  subtitle?: string;
  /** Right-aligned value for read-only rows. */
  value?: string;
  /** Right-aligned content that needs its own styling, such as an amount. */
  trailing?: ReactNode;
  leading?: ReactNode;
  position: ListRowPosition;
};

export function ListRow({
  title,
  subtitle,
  value,
  trailing,
  leading,
  position,
  onPress,
  ...props
}: ListRowProps) {
  const colors = useThemeColors();

  const isRoundedTop = position === "only" || position === "first";
  const isRoundedBottom = position === "only" || position === "last";

  const containerClassName = cn(
    "bg-surface flex-row items-center gap-x-3.5 px-4",
    isRoundedTop ? "rounded-t-group pt-1" : "-mt-px",
    isRoundedBottom && "rounded-b-group pb-1"
  );

  const content = (
    <>
      {leading}
      <View
        className={cn(
          "min-h-16 min-w-0 flex-1 flex-row items-center gap-x-3 py-2.5",
          !isRoundedTop && "border-border border-t"
        )}
      >
        <View className="min-w-0 flex-1 justify-center gap-y-0.5">
          <AppText weight="semibold" className="text-body" numberOfLines={2}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText
              tabular
              className="text-meta text-muted-foreground"
              numberOfLines={2}
            >
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {value ? (
          <AppText
            className="text-body text-muted-foreground max-w-[60%] text-right"
            numberOfLines={2}
          >
            {value}
          </AppText>
        ) : null}
        {trailing}
        {onPress ? (
          <ChevronRight
            color={colors.mutedForeground}
            size={16}
            strokeWidth={2}
          />
        ) : null}
      </View>
    </>
  );

  // Read-only rows are plain views so screen readers do not announce them as disabled buttons.
  if (!onPress) {
    return (
      <View accessible className={containerClassName}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      {...props}
      onPress={onPress}
      className={cn(containerClassName, "active:bg-raised")}
    >
      {content}
    </Pressable>
  );
}
