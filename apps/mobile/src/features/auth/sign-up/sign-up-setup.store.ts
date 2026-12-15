import { create } from "zustand";

type SignUpSetupState = {
  /** Lowercased email of the account being set up, or null. */
  setupEmail: string | null;
  startSetup: (email: string) => void;
  finishSetup: () => void;
};

/**
 * The account that just signed up and still has setup steps (verify email,
 * then phone). Scoped to that email so a later session for any other account
 * never opens setup. In memory only: an app restart mid-setup lands in the
 * app, which already prompts for email verification.
 */
export const useSignUpSetupStore = create<SignUpSetupState>((set) => ({
  setupEmail: null,
  startSetup: (email) => set({ setupEmail: email.trim().toLowerCase() }),
  finishSetup: () => set({ setupEmail: null }),
}));

/** Whether the signed-in account is the one in setup. */
export function isAccountInSetup(
  setupEmail: string | null,
  sessionEmail: string | undefined
) {
  return setupEmail !== null && sessionEmail?.toLowerCase() === setupEmail;
}
