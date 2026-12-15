import type { LucideIcon } from "lucide-react-native";
import { Navigation } from "lucide-react-native";
import { Pressable } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useThemeColors } from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

type NavigateButtonProps = {
  disabled: boolean;
  onPress: () => void;
};

/** The sheet's widest action: hands the current stop to the phone's maps app. */
export function NavigateButton({ disabled, onPress }: NavigateButtonProps) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Navigate"
      accessibilityHint="Opens your maps app with directions to this stop"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        "bg-chip h-13 flex-1 flex-row items-center justify-center gap-x-2 rounded-full active:opacity-70",
        disabled && "opacity-40"
      )}
    >
      <Navigation color={colors.accent} size={19} strokeWidth={2.2} />
      <AppText weight="semibold" className="text-body">
        Navigate
      </AppText>
    </Pressable>
  );
}

type SheetIconButtonProps = {
  icon: LucideIcon;
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
  /** For toggles such as showing the stops. */
  selected?: boolean;
};

/** A round secondary action beside Navigate. */
export function SheetIconButton({
  icon: Icon,
  accessibilityLabel,
  onPress,
  disabled = false,
  selected,
}: SheetIconButtonProps) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        "h-13 w-13 items-center justify-center rounded-full active:opacity-70",
        selected ? "bg-primary" : "bg-chip",
        disabled && "opacity-40"
      )}
    >
      <Icon
        color={selected ? colors.primaryForeground : colors.foreground}
        size={20}
        strokeWidth={2}
      />
    </Pressable>
  );
}
