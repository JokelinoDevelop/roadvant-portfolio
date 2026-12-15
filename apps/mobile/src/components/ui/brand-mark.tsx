import { View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { useThemeColors } from "@/lib/theme-colors";

// Small optical master of the mark (brand/logo/roadvant-symbol-small.svg),
// drawn on a 24 grid: two lanes taking a bend together. The inner lane keeps
// the light-palette brand blue in both themes, so it reads on either tile.
const OUTER_LANE =
  "M5.3 21V13.2A10.2 10.2 0 0 1 15.5 3H19.3V6.8H15.5A6.4 6.4 0 0 0 9.1 13.2V21Z";

const INNER_LANE =
  "M11.6 21V13.2A3.9 3.9 0 0 1 15.5 9.3H19.3V13.1H15.5A0.1 0.1 0 0 0 15.4 13.2V21Z";

const INNER_LANE_BLUE = "#3d4eea";

/** The Roadvant tile: the mark on the primary fill. */
export function BrandMark() {
  const colors = useThemeColors();

  return (
    <View
      accessible
      accessibilityLabel="Roadvant"
      accessibilityRole="image"
      className="bg-primary h-12 w-12 items-center justify-center rounded-2xl"
    >
      <Svg height={32} viewBox="0 0 24 24" width={32}>
        <Path d={OUTER_LANE} fill={colors.primaryForeground} />
        <Path d={INNER_LANE} fill={INNER_LANE_BLUE} />
      </Svg>
    </View>
  );
}
