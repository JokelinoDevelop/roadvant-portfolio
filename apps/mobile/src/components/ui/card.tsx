import type { ViewProps } from "react-native";
import { View } from "react-native";

import { cn } from "@/lib/utils";

type CardProps = ViewProps & { className?: string };

/** White surface with a hairline border and the soft card shadow. */
export function Card({ className, ...props }: CardProps) {
  return (
    <View
      {...props}
      className={cn(
        "border-border bg-surface shadow-card rounded-card border",
        className
      )}
    />
  );
}
