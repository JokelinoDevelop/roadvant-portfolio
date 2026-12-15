import { useMutation } from "@tanstack/react-query";

import { getInvitationRedirect } from "@/features/auth/accept-invitation/auth-redirect";
import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

export type SocialProvider = "google" | "microsoft";

export const socialProviderNames: Record<SocialProvider, string> = {
  google: "Google",
  microsoft: "Microsoft",
};

type SocialSignInInput = {
  provider: SocialProvider;
  /** Where the user was headed before signing in, as on email sign-in. */
  redirect?: string;
};

/**
 * Starts sign-in with Google or Microsoft. Better Auth sends the browser to
 * the provider and back through the API, which then lands on `callbackURL`,
 * or on the sign-in page with an `error` code when it did not complete. Both
 * must be absolute: the API is a different origin. The provider creates the
 * account on first use, so the same call serves sign-in and sign-up. Runs
 * only from a click, so `window` is safe here.
 */
export function useSocialSignIn() {
  return useMutation({
    mutationFn: async ({ provider, redirect }: SocialSignInInput) => {
      const { origin } = window.location;
      const invitation = getInvitationRedirect(redirect);

      const destination = invitation
        ? `/accept-invitation?invitationId=${encodeURIComponent(invitation.search.invitationId)}`
        : "/dashboard";

      const errorReturn = redirect
        ? `/?redirect=${encodeURIComponent(redirect)}`
        : "/";

      const { data, error } = await authClient.signIn.social({
        callbackURL: `${origin}${destination}`,
        errorCallbackURL: `${origin}${errorReturn}`,
        provider,
      });

      if (error) {
        throw toAuthError(
          error,
          `Could not start ${socialProviderNames[provider]} sign-in.`
        );
      }

      return data;
    },
  });
}
