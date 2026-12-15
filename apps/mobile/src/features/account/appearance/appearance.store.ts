import * as SecureStore from "expo-secure-store";
import { Appearance } from "react-native";
import { z } from "zod";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export const APPEARANCES = ["system", "light", "dark"] as const;

export type AppearancePreference = (typeof APPEARANCES)[number];

const preferenceSchema = z.object({ appearance: z.enum(APPEARANCES) });

type AppearanceState = {
  appearance: AppearancePreference;
  setAppearance: (appearance: AppearancePreference) => void;
};

/** Hands the choice to React Native, which repaints both the CSS tokens and `useThemeColors`. */
function applyAppearance(appearance: AppearancePreference) {
  Appearance.setColorScheme(
    appearance === "system" ? "unspecified" : appearance
  );
}

/**
 * The driver's light/dark choice on this phone. "System" follows the phone's
 * setting; an unreadable stored value falls back to it.
 */
export const useAppearanceStore = create<AppearanceState>()(
  persist(
    (set) => ({
      appearance: "system",
      setAppearance: (appearance) => {
        applyAppearance(appearance);
        set({ appearance });
      },
    }),
    {
      name: "appearance",
      partialize: ({ appearance }) => ({ appearance }),
      merge: (persisted, current) => {
        const preference = preferenceSchema.safeParse(persisted);

        return {
          ...current,
          appearance: preference.success
            ? preference.data.appearance
            : "system",
        };
      },
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyAppearance(state.appearance);
        }
      },
      storage: createJSONStorage(() => ({
        getItem: SecureStore.getItemAsync,
        removeItem: SecureStore.deleteItemAsync,
        setItem: SecureStore.setItemAsync,
      })),
    }
  )
);
