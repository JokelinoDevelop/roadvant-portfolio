import type { BetterAuthOptions } from "better-auth";
import { APIError } from "better-auth/api";
import { asc, eq } from "drizzle-orm";

import type { DatabaseService } from "@/core/database/database.provider";
import { members, users } from "@/core/database/schemas/auth.table";

/** What happens around Better Auth's own user and session inserts. */
export function createDatabaseHooks(database: DatabaseService) {
  return {
    user: {
      create: {
        // The phone plugin's field is writable on sign-up. A number only
        // arrives through verification; otherwise anyone could claim
        // someone else's number and block them from ever verifying it.
        before: (user) =>
          Promise.resolve({
            data: { ...user, phoneNumber: null, phoneNumberVerified: false },
          }),
      },
    },
    session: {
      create: {
        // A fresh session has no active organization, which forces every
        // organization endpoint to be called with an explicit organizationId.
        // Seed it with the user's oldest membership so the session is usable
        // straight after sign-in.
        before: async (session) => {
          if (await isAccountDeleted(database, session.userId)) {
            throw new APIError("FORBIDDEN", {
              message: "This account has been deleted.",
            });
          }

          const [membership] = await database
            .select({ organizationId: members.organizationId })
            .from(members)
            .where(eq(members.userId, session.userId))
            .orderBy(asc(members.createdAt))
            .limit(1);

          return {
            data: {
              ...session,
              activeOrganizationId: membership?.organizationId ?? null,
            },
          };
        },
        after: (session) => markActive(database, session),
      },
      // Better Auth refreshes a session in use about once a day (`updateAge`).
      update: {
        after: (session) => markActive(database, session),
      },
    },
  } satisfies BetterAuthOptions["databaseHooks"];
}

type SessionActivity = { userId: string; impersonatedBy?: string | null };

/**
 * Records that the user was just here, for the platform admin's user list.
 * An admin acting as the user is not the user being active.
 */
async function markActive(database: DatabaseService, session: SessionActivity) {
  if (session.impersonatedBy) {
    return;
  }

  await database
    .update(users)
    .set({ lastActiveAt: new Date() })
    .where(eq(users.id, session.userId));
}

/**
 * Whether the account is being deleted. No sign-in path (email code, Google,
 * password, a reset link, impersonation) may leave it with a session:
 * deleting removes sessions and credentials, and this keeps the account shut
 * while erasure is pending and after it, when only a nameplate row is left.
 */
async function isAccountDeleted(database: DatabaseService, userId: string) {
  const [account] = await database
    .select({ deletionRequestedAt: users.deletionRequestedAt })
    .from(users)
    .where(eq(users.id, userId));

  return Boolean(account?.deletionRequestedAt);
}
