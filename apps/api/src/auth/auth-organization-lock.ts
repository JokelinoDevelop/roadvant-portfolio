import { APIError, getSessionFromCtx } from "better-auth/api";
import { eq } from "drizzle-orm";
import { z } from "zod";

import type { DatabaseService } from "@/core/database/database.provider";
import { invitations, organizations } from "@/core/database/schemas/auth.table";

/** Better Auth organization writes the deletion lock applies to. */
const ORGANIZATION_WRITE_PATHS = new Set([
  "/organization/update",
  "/organization/update-member-role",
  "/organization/remove-member",
  "/organization/accept-invitation",
]);

const bodyIdsSchema = z.looseObject({
  organizationId: z.unknown(),
  invitationId: z.unknown(),
});

const uuidSchema = z.uuid();

/**
 * The same lock `OrganizationLockGuard` applies to the API: an organization
 * scheduled for deletion takes no changes through Better Auth either. Paths
 * that do not write an organization pass.
 */
export async function assertOrganizationWritable(
  ctx: Parameters<typeof getSessionFromCtx>[0],
  database: DatabaseService
) {
  if (!ORGANIZATION_WRITE_PATHS.has(ctx.path)) {
    return;
  }

  // Each id is read on its own; one that is not a UUID is Better Auth's to
  // reject, and must not hide the other.
  const parsedBody = bodyIdsSchema.safeParse(ctx.body ?? {});

  const fields = parsedBody.success
    ? parsedBody.data
    : { organizationId: null, invitationId: null };

  const body = {
    organizationId: uuidSchema.safeParse(fields.organizationId).data ?? null,
    invitationId: uuidSchema.safeParse(fields.invitationId).data ?? null,
  };

  const session = await getSessionFromCtx(ctx);

  let organizationId =
    body.organizationId ?? session?.session.activeOrganizationId ?? null;

  if (body.invitationId) {
    const [invitation] = await database
      .select({ organizationId: invitations.organizationId })
      .from(invitations)
      .where(eq(invitations.id, body.invitationId));

    organizationId = invitation?.organizationId ?? organizationId;
  }

  if (!organizationId) {
    return;
  }

  const [target] = await database
    .select({ deletionRequestedAt: organizations.deletionRequestedAt })
    .from(organizations)
    .where(eq(organizations.id, organizationId));

  if (target?.deletionRequestedAt) {
    throw new APIError("CONFLICT", {
      message:
        "This organization is scheduled for deletion, so it can't be changed.",
    });
  }
}
