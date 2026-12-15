import { ChevronsRight } from "lucide-react-native";
import { useEffect, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import { ActivityIndicator, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { haptics } from "@/lib/motion/haptics";
import { gestureSpring, timings } from "@/lib/motion/motion";
import { useThemeColors } from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

import { AppText } from "./app-text";

export const TRACK_HEIGHT = 60;

export const THUMB_SIZE = 48;

export const THUMB_INSET = 6;

/** Share of the travel the thumb must cover before release confirms. */
const CONFIRM_THRESHOLD = 0.85;
/** A selection tick each time the thumb crosses another quarter of the travel. */
const TICK_STEPS = 4;

type SlideToConfirmProps = {
  label: string;
  /** Spoken action for screen readers, which confirm with a double tap instead. */
  accessibilityLabel: string;
  onConfirm: () => void;
  /** Why confirming is unavailable; disables the slider and is read instead of the hint. */
  disabledReason?: string | null;
  loading?: boolean;
};

/**
 * A deliberate confirmation for actions that are recorded on the server, such
 * as arrival. The thumb returns to the start whenever it is released early or
 * the action finishes.
 */
export function SlideToConfirm({
  label,
  accessibilityLabel,
  onConfirm,
  disabledReason = null,
  loading = false,
}: SlideToConfirmProps) {
  const colors = useThemeColors();

  const disabled = disabledReason !== null;
  const [trackWidth, setTrackWidth] = useState(0);
  const offset = useSharedValue(0);
  const lastTick = useSharedValue(0);
  const travel = Math.max(trackWidth - THUMB_SIZE - THUMB_INSET * 2, 0);
  const isInactive = disabled || loading;

  // Return the thumb once the confirmed action settles. Callers key the slider
  // by action, so the next action starts from a fresh thumb.
  useEffect(() => {
    if (!loading) {
      offset.set(withSpring(0, gestureSpring));
    }
  }, [loading, offset]);

  // oxlint-disable-next-line react/capitalized-calls -- Gesture Handler's builder API, not a component.
  const pan = Gesture.Pan()
    .enabled(!isInactive && travel > 0)
    .activeOffsetX(8)
    .failOffsetY([-12, 12])
    .onBegin(() => {
      lastTick.set(0);
    })
    .onUpdate((event) => {
      const next = Math.min(Math.max(event.translationX, 0), travel);
      const tick = Math.floor((next / travel) * TICK_STEPS);

      offset.set(next);

      if (tick !== lastTick.get()) {
        lastTick.set(tick);
        scheduleOnRN(haptics.selection);
      }
    })
    .onEnd(() => {
      if (offset.get() >= travel * CONFIRM_THRESHOLD) {
        offset.set(withTiming(travel, { duration: timings.quick }));
        scheduleOnRN(onConfirm);
      } else {
        offset.set(withSpring(0, gestureSpring));
      }
    });

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.get() }],
  }));

  const labelStyle = useAnimatedStyle(() => ({
    opacity:
      travel > 0 ? interpolate(offset.get(), [0, travel * 0.6], [1, 0]) : 1,
  }));

  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={disabledReason ?? "Double tap to confirm"}
      accessibilityState={{ disabled: isInactive, busy: loading }}
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={() => {
        if (!isInactive) {
          onConfirm();
        }
      }}
      onLayout={(event: LayoutChangeEvent) =>
        setTrackWidth(event.nativeEvent.layout.width)
      }
      className={cn(
        "bg-primary justify-center rounded-full",
        disabled && "opacity-50"
      )}
      style={{ height: TRACK_HEIGHT }}
    >
      <Animated.View
        style={[
          {
            position: "absolute",
            left: 0,
            right: 0,
            alignItems: "center",
            paddingLeft: THUMB_SIZE,
          },
          labelStyle,
        ]}
      >
        <AppText
          weight="semibold"
          numberOfLines={1}
          // The track keeps its height; large text shrinks to fit instead of clipping.
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          className="text-primary-foreground px-4 text-[16px]"
        >
          {label}
        </AppText>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          style={[
            {
              position: "absolute",
              left: THUMB_INSET,
              width: THUMB_SIZE,
              height: THUMB_SIZE,
              borderRadius: THUMB_SIZE / 2,
              backgroundColor: colors.primaryForeground,
              alignItems: "center",
              justifyContent: "center",
            },
            thumbStyle,
          ]}
        >
          {loading ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <ChevronsRight color={colors.primary} size={22} strokeWidth={2.2} />
          )}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
