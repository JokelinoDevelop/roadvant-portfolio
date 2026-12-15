import { View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";

import { useThemeColors } from "@/lib/theme-colors";

const pulse = {
  from: { opacity: 0.9, transform: [{ scale: 1 }] },
  to: { opacity: 0, transform: [{ scale: 2.4 }] },
};

const DOT_SIZE = 8;

/** A green dot with a soft ring that breathes outward: "live and ready". */
export function PulsingDot() {
  const colors = useThemeColors();

  const reduceMotion = useReducedMotion();

  return (
    <View aria-hidden className="h-5 w-5 items-center justify-center">
      {reduceMotion ? null : (
        <Animated.View
          style={{
            position: "absolute",
            width: DOT_SIZE,
            height: DOT_SIZE,
            borderRadius: DOT_SIZE / 2,
            backgroundColor: colors.live,
            animationName: pulse,
            animationDuration: 1600,
            animationIterationCount: "infinite",
            animationTimingFunction: "ease-out",
          }}
        />
      )}
      <View
        style={{
          width: DOT_SIZE,
          height: DOT_SIZE,
          borderRadius: DOT_SIZE / 2,
          backgroundColor: colors.live,
        }}
      />
    </View>
  );
}
