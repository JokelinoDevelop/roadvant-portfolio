import { useColorScheme } from "react-native";

/** JS mirror of the palettes in `src/app/global.css`, for props that cannot take class names. */
const lightColors = {
  background: "#f2f3f5",
  border: "#e4e6ea",
  foreground: "#0b0c0e",
  mutedForeground: "#5e6470",
  chip: "#eef0f3",
  primary: "#0b0c0e",
  primaryForeground: "#ffffff",
  accent: "#3d4eea",
  surface: "#ffffff",
  live: "#12a150",
  warning: "#a3410b",
  /** Expiry bar and urgent amber; brighter than the warning text color. */
  warningBright: "#f08c2e",
  success: "#0b7a43",
  destructive: "#b42318",
  destructiveBright: "#e5483b",
  liveGlow: "rgba(18, 161, 80, 0.2)",
  /** Dims the screen behind sheets and dialogs. */
  scrim: "rgba(11, 12, 14, 0.4)",
} as const;

export type ThemeColors = { [Key in keyof typeof lightColors]: string };

const darkColors: ThemeColors = {
  background: "#0c0d10",
  border: "#2a2d33",
  foreground: "#f2f3f5",
  mutedForeground: "#9aa0ab",
  chip: "#23262c",
  primary: "#f2f3f5",
  primaryForeground: "#0b0c0e",
  accent: "#8094ff",
  surface: "#16181c",
  live: "#2fcb72",
  warning: "#f5a25d",
  warningBright: "#f5a25d",
  success: "#3dd68c",
  destructive: "#ff7b6e",
  destructiveBright: "#ff7b6e",
  liveGlow: "rgba(47, 203, 114, 0.22)",
  scrim: "rgba(0, 0, 0, 0.6)",
};

/** The palette for the active color scheme; follows the system or the driver's Appearance choice. */
export function useThemeColors(): ThemeColors {
  return useColorScheme() === "dark" ? darkColors : lightColors;
}
