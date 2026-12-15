import { APIError, getAuthoritativeSessionFromCtx } from "better-auth/api";
import type { getSessionFromCtx } from "better-auth/api";
import { eq } from "drizzle-orm";
import { z } from "zod";

import type { DatabaseService } from "@/core/database/database.provider";
import { sessions, users } from "@/core/database/schemas/auth.table";

/** Better Auth admin endpoints that act on the user named in the body. */
const USER_TARGET_PATHS = new Set([
  "/admin/ban-user",
  "/admin/impersonate-user",
  "/admin/list-user-sessions",
  "/admin/revoke-user-sessions",
  "/admin/unban-user",
]);

/** Acts on one session, named by its token instead of its user. */
const SESSION_TARGET_PATH = "/admin/revoke-user-session";

const targetSchema = z.looseObject({
  sessionToken: z.string().optional(),
  userId: z.coerce.string().optional(),
});

/**
 * Holds Better Auth's admin endpoints to the rule `GET /users/:id` applies: an
 * admin acts on ordinary users only, a superadmin on everyone. Better Auth
 * knows one admin level, so without this an admin could ban, impersonate or
 * sign out a superadmin by calling it directly. A user the admin may not see
 * is reported as missing, as the directory reports them.
 */
export async function assertAdminMayActOnTarget(
  ctx: Parameters<typeof getSessionFromCtx>[0],
  database: DatabaseService
) {
  const isUserTarget = USER_TARGET_PATHS.has(ctx.path);

  if (!isUserTarget && ctx.path !== SESSION_TARGET_PATH) {
    return;
  }

  // Read as the endpoints read it, so a role change counts at once.
  const actor = await getAuthoritativeSessionFromCtx(ctx);

  // Anyone else is Better Auth's to answer: a superadmin passes, and a
  // signed-out caller or an ordinary user is refused by the endpoint.
  if (actor?.user.role !== "admin") {
    return;
  }

  const parsedBody = targetSchema.safeParse(ctx.body ?? {});
  const body = parsedBody.success ? parsedBody.data : {};

  const userId = isUserTarget
    ? body.userId
    : await findSessionUserId(database, body.sessionToken);

  // No target to judge: the endpoint rejects the body or finds nothing.
  if (!userId || !z.uuid().safeParse(userId).success) {
    return;
  }

  const [target] = await database
    .select({
      deletionRequestedAt: users.deletionRequestedAt,
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, userId));

  if (!target) {
    return;
  }

  if (target.role !== "user" || target.deletionRequestedAt) {
    throw new APIError("NOT_FOUND", { message: "User not found" });
  }
}

async function findSessionUserId(
  database: DatabaseService,
  sessionToken: string | undefined
) {
  if (!sessionToken) {
    return;
  }

  const [session] = await database
    .select({ userId: sessions.userId })
    .from(sessions)
    .where(eq(sessions.token, sessionToken));

  return session?.userId;
}
