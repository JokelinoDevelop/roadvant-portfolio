import { Pressable } from "react-native";

import { cn } from "@/lib/utils";

import { AppText } from "./app-text";

type FilterChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

/** A pill that narrows a list; the selected chip is filled. */
export function FilterChip({ label, selected, onPress }: FilterChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={cn(
        "h-9 justify-center rounded-full px-4",
        selected ? "bg-primary" : "border-border bg-surface border"
      )}
    >
      <AppText
        weight={selected ? "semibold" : "medium"}
        className={cn(
          "text-label",
          selected ? "text-primary-foreground" : "text-foreground"
        )}
      >
        {label}
      </AppText>
    </Pressable>
  );
}
