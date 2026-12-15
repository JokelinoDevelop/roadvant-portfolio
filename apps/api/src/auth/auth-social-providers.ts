import type { BetterAuthOptions } from "better-auth";

import { env } from "@/env";

type SocialProviders = NonNullable<BetterAuthOptions["socialProviders"]>;

const google = {
  clientId: env.GOOGLE_CLIENT_ID,
  clientSecret: env.GOOGLE_CLIENT_SECRET,
  prompt: "select_account",
} satisfies SocialProviders["google"];

/**
 * Sign-in with Google and, where its credentials are set, Microsoft.
 *
 * Microsoft accepts work, school and personal accounts (`common`). Its email
 * claim is only trusted when the token says the address is verified, which
 * the Entra app registration must ask for (the `email` and
 * `verified_primary_email` optional claims). Without that the user arrives
 * unverified: a new account goes through the email code like any other, and
 * an existing account with the same address is not linked. That is what
 * stops a tenant from signing in as someone else by renaming a mailbox.
 */
function createSocialProviders(): SocialProviders {
  if (!env.MICROSOFT_CLIENT_ID || !env.MICROSOFT_CLIENT_SECRET) {
    return { google };
  }

  return {
    google,
    microsoft: {
      clientId: env.MICROSOFT_CLIENT_ID,
      clientSecret: env.MICROSOFT_CLIENT_SECRET,
      prompt: "select_account",
      tenantId: "common",
    },
  };
}

export const socialProviders = createSocialProviders();
