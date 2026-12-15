import { Legal } from "@roadvant/api-client";
import { onlineManager, useMutation } from "@tanstack/react-query";

import { authClient } from "@/lib/auth-client";
import { logger } from "@/lib/logger";

import { useSignUpSetupStore } from "./sign-up-setup.store";

type SignUpInput = {
  name: string;
  email: string;
  password: string;
};

function signUpError(error: {
  status: number;
  code?: string;
  message?: string;
}) {
  if (error.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
    return new Error(
      "An account with this email already exists. Sign in instead."
    );
  }

  if (error.status === 429) {
    return new Error("Too many attempts. Wait a minute before trying again.");
  }

  return new Error(
    error.message ?? "Unable to create your account. Please try again."
  );
}

/**
 * Creates the account and signs the driver in. Setup starts before the request:
 * Better Auth refreshes the session right after sign-up succeeds and the
 * navigator remounts with a fresh QueryClient, so the root guard must already
 * know this account is in setup when the session arrives.
 */
export function useSignUp() {
  return useMutation({
    mutationFn: async ({ name, email, password }: SignUpInput) => {
      if (!onlineManager.isOnline()) {
        throw new Error("You're offline. Reconnect and try again.");
      }

      const { data, error } = await authClient.signUp.email({
        email,
        name: name.trim(),
        password,
      });

      if (error) {
        throw signUpError(error);
      }

      await recordSignUpAcceptance();

      return data;
    },
    onMutate: ({ email }) => useSignUpSetupStore.getState().startSetup(email),
    onError: () => useSignUpSetupStore.getState().finishSetup(),
  });
}

/**
 * Creating an account is agreeing to the terms linked under the button, which
 * are the versions the API publishes now. The account already exists here, so
 * a failed record must not fail sign-up: the root guard asks the driver to
 * accept before the app opens.
 */
async function recordSignUpAcceptance() {
  try {
    const { data } = await Legal.get({ throwOnError: true });

    await Legal.accept({ body: data.current, throwOnError: true });
  } catch (error) {
    logger.warn("Recording terms acceptance at sign-up failed", error);
  }
}
