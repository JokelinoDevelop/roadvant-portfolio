/** Geist families registered by `AppFonts`; React Native selects weights by family name. */
export const fontFamilies = {
  regular: "Geist-Regular",
  medium: "Geist-Medium",
  semibold: "Geist-SemiBold",
} as const;

export type FontWeight = keyof typeof fontFamilies;
