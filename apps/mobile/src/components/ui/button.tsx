import type { PressableProps } from "react-native";
import { ActivityIndicator, Pressable, View } from "react-native";

import { useThemeColors } from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

import { AppText } from "./app-text";

type ButtonProps = PressableProps & {
  title: string;
  loading?: boolean;
  loadingTitle?: string;
  className?: string;
  /** Primary is the screen's main action; secondary sits on a chip fill. */
  variant?: "primary" | "secondary";
  size?: "default" | "large";
};

export function Button({
  title,
  loading = false,
  loadingTitle,
  className,
  disabled,
  variant = "primary",
  size = "default",
  ...props
}: ButtonProps) {
  const colors = useThemeColors();

  const isDisabled = disabled || loading;
  const isPrimary = variant === "primary";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      className={cn(
        "w-full items-center justify-center rounded-full px-5 active:opacity-80",
        size === "large" ? "min-h-14" : "min-h-12",
        isPrimary ? "bg-primary" : "bg-chip",
        isDisabled && "opacity-50",
        className
      )}
      disabled={isDisabled}
      {...props}
    >
      <View className="w-full min-w-0 flex-row items-center justify-center gap-x-2">
        {loading ? (
          <ActivityIndicator
            color={isPrimary ? colors.primaryForeground : colors.foreground}
            size="small"
          />
        ) : null}
        <AppText
          weight="semibold"
          className={cn(
            "min-w-0 shrink text-center",
            size === "large" ? "text-[17px] leading-[22px]" : "text-body",
            isPrimary ? "text-primary-foreground" : "text-foreground"
          )}
        >
          {loading ? (loadingTitle ?? title) : title}
        </AppText>
      </View>
    </Pressable>
  );
}
