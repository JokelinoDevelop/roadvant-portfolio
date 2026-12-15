import { ArrowDown } from "lucide-react-native";
import { Pressable } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useThemeColors } from "@/lib/theme-colors";

type NewMessagesPillProps = {
  count: number;
  onJump: () => void;
};

/** Floats over the thread while the driver is scrolled up and messages arrive. */
export function NewMessagesPill({ count, onJump }: NewMessagesPillProps) {
  const colors = useThemeColors();
  const label = `${count} new ${count === 1 ? "message" : "messages"}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, jump to the newest`}
      onPress={onJump}
      className="bg-primary absolute bottom-3 min-h-11 flex-row items-center gap-x-1.5 self-center rounded-full px-4 shadow-lg active:opacity-80"
    >
      <AppText weight="semibold" className="text-label text-primary-foreground">
        {label}
      </AppText>
      <ArrowDown color={colors.primaryForeground} size={16} strokeWidth={2} />
    </Pressable>
  );
}
