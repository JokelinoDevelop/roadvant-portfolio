import * as SecureStore from "expo-secure-store";
import { z } from "zod";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

const completionSchema = z.object({ hasCompletedOnboarding: z.boolean() });
type OnboardingCompletion = z.infer<typeof completionSchema>;
type HydrationStatus = "loading" | "ready" | "error";

type OnboardingState = OnboardingCompletion & {
  hydrationStatus: HydrationStatus;
  completeOnboarding: () => void;
  resetOnboarding: () => void;
  setHydrationStatus: (status: HydrationStatus) => void;
};

export const useOnboardingStore = create<
  OnboardingState,
  [["zustand/persist", OnboardingCompletion]]
>((setHydrationState, get, api) =>
  persist<OnboardingState, [], [], OnboardingCompletion>(
    (setCompletion) => ({
      hasCompletedOnboarding: false,
      hydrationStatus: "loading",
      completeOnboarding: () => setCompletion({ hasCompletedOnboarding: true }),
      resetOnboarding: () => setCompletion({ hasCompletedOnboarding: false }),
      // Hydration must not write defaults over storage before it has been read.
      setHydrationStatus: (hydrationStatus) =>
        setHydrationState({ hydrationStatus }),
    }),
    {
      // Keep the original key so installed apps retain their completion state.
      name: "auth-store",
      partialize: ({ hasCompletedOnboarding }) => ({ hasCompletedOnboarding }),
      merge: (persisted, current) => {
        const completion = completionSchema.safeParse(persisted);

        return {
          ...current,
          hasCompletedOnboarding: completion.success
            ? completion.data.hasCompletedOnboarding
            : false,
        };
      },
      onRehydrateStorage: (state) => {
        state.setHydrationStatus("loading");

        return (_persistedState, error) => {
          state.setHydrationStatus(error ? "error" : "ready");
        };
      },
      storage: createJSONStorage(() => ({
        getItem: SecureStore.getItemAsync,
        removeItem: SecureStore.deleteItemAsync,
        setItem: SecureStore.setItemAsync,
      })),
    }
  )(setHydrationState, get, api)
);
