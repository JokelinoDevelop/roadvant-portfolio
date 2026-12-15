import {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  ReduceMotion,
} from "react-native-reanimated";
import type { WithTimingConfig } from "react-native-reanimated";

/**
 * Motion for a utility app: short, eased, no bounce. Interface chrome (tabs,
 * selections, press feedback, lists) moves on timing curves; springs are kept
 * for gesture-driven surfaces only, where they carry the finger's velocity.
 */

/** Durations in milliseconds. */
export const timings = {
  quick: 120,
  base: 200,
  slow: 260,
} as const;

/** Material's standard curves: decelerate into place, accelerate out of view. */
export const easings = {
  standard: Easing.bezier(0.2, 0, 0, 1),
  exit: Easing.bezier(0.3, 0, 1, 1),
} as const;

/** Things moving into place on screen: tab highlight, segment thumb, bars returning. */
export const moveTiming: WithTimingConfig = {
  duration: timings.base,
  easing: easings.standard,
  reduceMotion: ReduceMotion.System,
};

/** Things leaving the screen, e.g. the tab bar hiding on a detail screen. */
export const exitTiming: WithTimingConfig = {
  duration: timings.quick,
  easing: easings.exit,
  reduceMotion: ReduceMotion.System,
};

/** Press feedback: the scale follows the finger without overshooting. */
export const pressTiming: WithTimingConfig = {
  duration: 90,
  easing: easings.standard,
  reduceMotion: ReduceMotion.System,
};

/**
 * Gesture-driven surfaces (sheets, the confirm slider) settling after release.
 * Critically damped, and clamped so nothing bounces past its rest point.
 */
export const gestureSpring = {
  damping: 40,
  stiffness: 420,
  mass: 0.9,
  overshootClamping: true,
} as const;

/** Pressed cards and rows shrink to this scale. */
export const PRESSED_SCALE = 0.97;

const STAGGER_MS = 18;
/** Rows beyond this enter together; nobody waits for the fifth card. */
const MAX_STAGGERED_ROWS = 4;

/**
 * Entry for the `index`th list row on a list's first load: a short fade with a
 * small stagger. Reduced motion is honoured by Reanimated through `ReduceMotion.System`.
 */
export function listEntering(index: number) {
  return FadeIn.duration(timings.base)
    .delay(Math.min(index, MAX_STAGGERED_ROWS) * STAGGER_MS)
    .reduceMotion(ReduceMotion.System);
}

/** Rows leaving a list, e.g. a request just accepted or declined. */
export const listExiting = FadeOut.duration(timings.quick).reduceMotion(
  ReduceMotion.System
);

/** Remaining rows close the gap a departed row left, on the standard curve. */
export const listLayout = LinearTransition.duration(timings.base)
  .easing(easings.standard)
  .reduceMotion(ReduceMotion.System);
