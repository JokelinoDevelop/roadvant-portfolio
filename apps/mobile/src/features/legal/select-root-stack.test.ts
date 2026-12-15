import { describe, expect, it } from "vitest";

import { selectRootStack } from "./select-root-stack";

const signedIn = {
  hasCompletedOnboarding: true,
  isLoggedIn: true,
  isSettingUp: false,
};

describe(selectRootStack, () => {
  it("stops a signed-in driver who has not accepted the current terms", () => {
    expect(
      selectRootStack({ ...signedIn, hasAcceptedCurrentTerms: false })
    ).toBe("legal");
  });

  it("opens the app once the current terms are accepted", () => {
    expect(
      selectRootStack({ ...signedIn, hasAcceptedCurrentTerms: true })
    ).toBe("app");
  });

  it("opens nothing until the acceptance answer is known", () => {
    expect(
      selectRootStack({ ...signedIn, hasAcceptedCurrentTerms: null })
    ).toBeNull();
  });

  it("finishes sign-up setup before asking, since sign-up records acceptance", () => {
    expect(
      selectRootStack({
        ...signedIn,
        hasAcceptedCurrentTerms: null,
        isSettingUp: true,
      })
    ).toBe("setup");
  });

  it("never asks a signed-out driver", () => {
    expect(
      selectRootStack({
        ...signedIn,
        hasAcceptedCurrentTerms: null,
        isLoggedIn: false,
      })
    ).toBe("auth");
  });
});
