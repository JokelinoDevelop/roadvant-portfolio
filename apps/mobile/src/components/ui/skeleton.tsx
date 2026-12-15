import { StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";

import { useThemeColors } from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

const pulse = { from: { opacity: 1 }, to: { opacity: 0.5 } };

type SkeletonProps = { className?: string };

/** Placeholder block that gently pulses while content loads. */
export function Skeleton({ className }: SkeletonProps) {
  const colors = useThemeColors();

  const reduceMotion = useReducedMotion();

  return (
    <View aria-hidden className={cn("overflow-hidden rounded-lg", className)}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: colors.chip },
          reduceMotion
            ? undefined
            : {
                animationName: pulse,
                animationDuration: 800,
                animationIterationCount: "infinite",
                animationDirection: "alternate",
              },
        ]}
      />
    </View>
  );
}
