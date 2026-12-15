import { useMutation } from "@tanstack/react-query";

import { authClient } from "@/lib/auth-client";

export type SocialProvider = "google" | "facebook";

type SocialSignInInput = {
  provider: SocialProvider;
};

export function useSocialSignIn() {
  return useMutation({
    mutationFn: async ({ provider }: SocialSignInInput) => {
      const { data, error } = await authClient.signIn.social({
        callbackURL: "/",
        provider,
      });

      if (error) {
        throw new Error(
          error.message ?? "Unable to sign in. Please try again."
        );
      }

      return data;
    },
  });
}
