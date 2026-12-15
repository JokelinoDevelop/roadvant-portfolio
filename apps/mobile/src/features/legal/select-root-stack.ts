export type RootStack = "onboarding" | "auth" | "setup" | "legal" | "app";

type RootStackInput = {
  hasCompletedOnboarding: boolean;
  isLoggedIn: boolean;
  isSettingUp: boolean;
  /** `null` while the answer is unknown; the caller shows loading or an error. */
  hasAcceptedCurrentTerms: boolean | null;
};

/**
 * Which top-level stack the navigator may open. A signed-in driver reaches
 * the app only after accepting the current terms; sign-up records acceptance
 * itself, so setup is never interrupted by the review screen.
 */
export function selectRootStack({
  hasCompletedOnboarding,
  isLoggedIn,
  isSettingUp,
  hasAcceptedCurrentTerms,
}: RootStackInput): RootStack | null {
  if (!hasCompletedOnboarding) {
    return "onboarding";
  }

  if (!isLoggedIn) {
    return "auth";
  }

  if (isSettingUp) {
    return "setup";
  }

  if (hasAcceptedCurrentTerms === null) {
    return null;
  }

  return hasAcceptedCurrentTerms ? "app" : "legal";
}
