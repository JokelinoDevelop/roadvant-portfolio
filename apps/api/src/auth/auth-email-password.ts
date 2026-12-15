import type { BetterAuthOptions } from "better-auth";

import type { AuthEmails } from "./auth-emails";

/** Email and password sign-in, with reset emails queued. */
export function createEmailAndPasswordOptions(emails: AuthEmails) {
  return {
    enabled: true,
    // Length is the only rule. The ceiling admits passphrases and what
    // password managers generate; the floor stays at 8 so accounts, seeds
    // and scripts made under the earlier rule keep working, while the web
    // and mobile forms ask a new password for 12.
    maxPasswordLength: 128,
    minPasswordLength: 8,
    resetPasswordTokenExpiresIn: 1800, // 1800 s = 30min
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url, token }) => {
      try {
        await emails.enqueueResetPassword(user.email, url, token);
      } catch {
        // Better Auth logs callback failures. Keep credentials and SQL values
        // out of the error passed to its logger.
        throw new Error("Auth email enqueue failed");
      }
    },
  } satisfies BetterAuthOptions["emailAndPassword"];
}
