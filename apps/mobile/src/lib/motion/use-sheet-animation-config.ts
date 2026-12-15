import { useBottomSheetSpringConfigs } from "@gorhom/bottom-sheet";
import { ReduceMotion } from "react-native-reanimated";

import { gestureSpring } from "./motion";

/** Sheets follow the finger, then settle without bouncing past their snap point. */
export function useSheetAnimationConfig() {
  return useBottomSheetSpringConfigs({
    ...gestureSpring,
    reduceMotion: ReduceMotion.System,
  });
}
