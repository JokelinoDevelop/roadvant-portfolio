import type { TextProps } from "react-native";
import { Text } from "react-native";

import { fontFamilies } from "@/lib/fonts";
import type { FontWeight } from "@/lib/fonts";
import { cn } from "@/lib/utils";

type AppTextProps = TextProps & {
  className?: string;
  weight?: FontWeight;
  /** Fixed-width digits, for times, counts and countdowns. */
  tabular?: boolean;
};

export function AppText({
  weight = "regular",
  tabular = false,
  className,
  style,
  ...props
}: AppTextProps) {
  return (
    <Text
      {...props}
      className={cn("text-foreground", className)}
      style={[
        {
          fontFamily: fontFamilies[weight],
          fontVariant: tabular ? ["tabular-nums"] : undefined,
        },
        style,
      ]}
    />
  );
}
