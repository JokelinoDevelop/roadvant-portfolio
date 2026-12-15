import { View } from "react-native";

import { cn } from "@/lib/utils";

import { AppText } from "./app-text";

const toneClasses = {
  new: { container: "bg-badge-new", label: "text-badge-new-foreground" },
  success: { container: "bg-success-muted", label: "text-success" },
  neutral: { container: "bg-chip", label: "text-foreground" },
  warning: { container: "bg-warning-muted", label: "text-warning" },
  danger: { container: "bg-destructive-muted", label: "text-destructive" },
} as const;

type StatusBadgeProps = {
  label: string;
  tone: keyof typeof toneClasses;
};

export function StatusBadge({ label, tone }: StatusBadgeProps) {
  return (
    <View
      className={cn(
        "self-start rounded-full px-[9px] py-1",
        toneClasses[tone].container
      )}
    >
      <AppText
        weight="semibold"
        className={cn("text-caption", toneClasses[tone].label)}
      >
        {label}
      </AppText>
    </View>
  );
}
