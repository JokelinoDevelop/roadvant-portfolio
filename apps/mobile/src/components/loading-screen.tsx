import { View } from "react-native";

import { BrandMark } from "@/components/ui/brand-mark";

/** Shown while the session is checked: the brand tile, as on the splash screen. */
export function LoadingScreen() {
  return (
    <View
      accessibilityLabel="Loading"
      className="bg-background flex-1 items-center justify-center"
    >
      <BrandMark />
    </View>
  );
}
