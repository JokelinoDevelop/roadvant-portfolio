import { Check } from "lucide-react-native";
import { View } from "react-native";
import Animated, {
  FadeIn,
  ReduceMotion,
  ZoomIn,
} from "react-native-reanimated";

import { easings, timings } from "@/lib/motion/motion";
import { useThemeColors } from "@/lib/theme-colors";

import { AppText } from "./app-text";
import { THUMB_INSET, THUMB_SIZE, TRACK_HEIGHT } from "./slide-to-confirm";

/** The track turns green under the thumb that just reached the end. */
const trackEntering = FadeIn.duration(timings.base)
  .easing(easings.standard)
  .reduceMotion(ReduceMotion.System);

/** The check settles into the thumb once the green has started to show. */
const checkEntering = ZoomIn.duration(timings.slow)
  .delay(timings.quick)
  .easing(easings.standard)
  .reduceMotion(ReduceMotion.System);

const labelEntering = FadeIn.duration(timings.base)
  .delay(timings.quick)
  .reduceMotion(ReduceMotion.System);

type SlideConfirmedProps = {
  /** What was recorded, e.g. "Arrived at Peachtree Packaging". */
  message: string;
};

/**
 * A slider's success state, shown in its place once the server has recorded
 * the action: same size as the slider, so nothing around it moves.
 */
export function SlideConfirmed({ message }: SlideConfirmedProps) {
  const colors = useThemeColors();

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={message}
      accessibilityLiveRegion="polite"
      className="bg-primary justify-center overflow-hidden rounded-full"
      style={{ height: TRACK_HEIGHT }}
    >
      <Animated.View
        entering={trackEntering}
        className="bg-success absolute inset-0"
      />
      <Animated.View
        entering={labelEntering}
        style={{ paddingRight: THUMB_SIZE + THUMB_INSET }}
        className="items-center"
      >
        <AppText
          weight="semibold"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          className="px-4 text-[16px]"
          style={{ color: colors.surface }}
        >
          {message}
        </AppText>
      </Animated.View>
      <View
        className="absolute items-center justify-center rounded-full"
        style={{
          right: THUMB_INSET,
          width: THUMB_SIZE,
          height: THUMB_SIZE,
          backgroundColor: colors.surface,
        }}
      >
        <Animated.View entering={checkEntering}>
          <Check color={colors.success} size={24} strokeWidth={2.6} />
        </Animated.View>
      </View>
    </View>
  );
}
