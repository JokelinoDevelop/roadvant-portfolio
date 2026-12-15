import { View } from "react-native";

import { cn } from "@/lib/utils";

import { AppText } from "./app-text";

const toneClasses = {
  live: { dot: "bg-live", label: "text-success" },
  warning: { dot: "bg-warning", label: "text-warning" },
  neutral: { dot: "bg-muted-foreground", label: "text-foreground" },
} as const;

type LivePillProps = {
  label: string;
  tone: keyof typeof toneClasses;
  /** Floating pills sit on maps and media; inline ones on cards. */
  size?: "floating" | "inline";
};

/** Status pill with a leading dot, e.g. "Recording · synced". */
export function LivePill({ label, tone, size = "floating" }: LivePillProps) {
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={label}
      className={cn(
        "border-border bg-surface/90 flex-row items-center gap-x-2 self-start rounded-full border",
        size === "floating" ? "shadow-float h-9 px-3.5" : "h-7 px-2.5"
      )}
    >
      <View
        className={cn(
          "rounded-full p-[3px]",
          tone === "live" ? "bg-live/20" : "bg-transparent"
        )}
      >
        <View
          className={cn("h-[7px] w-[7px] rounded-full", toneClasses[tone].dot)}
        />
      </View>
      <AppText
        weight="semibold"
        numberOfLines={1}
        className={cn(
          size === "floating" ? "text-meta" : "text-caption",
          toneClasses[tone].label
        )}
      >
        {label}
      </AppText>
    </View>
  );
}
