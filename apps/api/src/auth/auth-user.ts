import type { BetterAuthOptions } from "better-auth";

/** Fields Roadvant adds to Better Auth's user. */
export const authUserOptions = {
  additionalFields: {
    // Account deletion (`users/account-deletion`): set when the user asks
    // to delete their account, then `deletedAt` once the background job
    // has erased their personal data. Neither is writable through auth.
    deletionRequestedAt: {
      input: false,
      required: false,
      returned: false,
      type: "date",
    },
    deletedAt: {
      input: false,
      required: false,
      returned: false,
      type: "date",
    },
    // Kept by the session hooks in `auth-database-hooks.ts`.
    lastActiveAt: {
      input: false,
      required: false,
      returned: false,
      type: "date",
    },
  },
} satisfies BetterAuthOptions["user"];
