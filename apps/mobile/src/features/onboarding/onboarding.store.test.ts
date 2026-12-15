import { waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const secureStore = vi.hoisted(() => ({
  getItemAsync: vi.fn<(key: string) => Promise<string | null>>(),
  setItemAsync: vi.fn<(key: string, value: string) => Promise<void>>(),
  deleteItemAsync: vi.fn<(key: string) => Promise<void>>(),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- SecureStore is a native boundary.
vi.mock("expo-secure-store", () => secureStore);

describe("onboarding persistence", () => {
  beforeEach(() => {
    vi.resetModules();
    secureStore.getItemAsync.mockReset().mockResolvedValue(null);
    secureStore.setItemAsync.mockReset().mockResolvedValue();
    secureStore.deleteItemAsync.mockReset().mockResolvedValue();
  });

  it("exposes failed hydration and restores legacy completion after retry", async () => {
    secureStore.getItemAsync.mockRejectedValueOnce(new Error("Storage locked"));

    const { useOnboardingStore } = await import("./onboarding.store");

    await waitFor(() =>
      expect(useOnboardingStore.getState().hydrationStatus).toBe("error")
    );

    secureStore.getItemAsync.mockImplementation((key) =>
      Promise.resolve(
        key === "auth-store"
          ? JSON.stringify({
              state: { hasCompletedOnboarding: true, _hasHydrated: true },
              version: 0,
            })
          : null
      )
    );

    await useOnboardingStore.persist.rehydrate();

    expect(useOnboardingStore.getState()).toMatchObject({
      hasCompletedOnboarding: true,
      hydrationStatus: "ready",
    });
  });

  it("defaults invalid stored completion instead of skipping onboarding", async () => {
    secureStore.getItemAsync.mockResolvedValue(
      JSON.stringify({
        state: { hasCompletedOnboarding: "true", hydrationStatus: "ready" },
        version: 0,
      })
    );

    const { useOnboardingStore } = await import("./onboarding.store");

    await waitFor(() =>
      expect(useOnboardingStore.getState().hydrationStatus).toBe("ready")
    );

    expect(useOnboardingStore.getState().hasCompletedOnboarding).toBeFalsy();
  });
});
