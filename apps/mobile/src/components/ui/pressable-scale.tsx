import type { ReactNode } from "react";
import type { GestureResponderEvent, PressableProps } from "react-native";
import { Pressable } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { haptics } from "@/lib/motion/haptics";
import { PRESSED_SCALE, pressTiming } from "@/lib/motion/motion";

type PressableScaleProps = Omit<PressableProps, "children"> & {
  children: ReactNode;
  className?: string;
};

/**
 * A pressable card or row: its content scales down while pressed and a light
 * haptic confirms the tap. Reduced motion keeps the haptic but not the scale.
 */
export function PressableScale({
  children,
  onPressIn,
  onPressOut,
  onPress,
  ...props
}: PressableScaleProps) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Pressable
      {...props}
      onPressIn={(event) => {
        if (!reduceMotion) {
          scale.set(withTiming(PRESSED_SCALE, pressTiming));
        }

        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        scale.set(withTiming(1, pressTiming));
        onPressOut?.(event);
      }}
      onPress={(event: GestureResponderEvent) => {
        haptics.lightImpact();
        onPress?.(event);
      }}
    >
      <Animated.View style={contentStyle}>{children}</Animated.View>
    </Pressable>
  );
}
