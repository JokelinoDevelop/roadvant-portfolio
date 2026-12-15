import { APIError, createAuthMiddleware } from "better-auth/api";
import type { getSessionFromCtx } from "better-auth/api";
import { z } from "zod";

import type { DatabaseService } from "@/core/database/database.provider";

import { assertAdminMayActOnTarget } from "./auth-admin-targets";
import { assertOrganizationWritable } from "./auth-organization-lock";
import { assertPhoneVerificationAllowed } from "./auth-phone-number";
import { ORGANIZATION_ROLES } from "./organization.permissions";
import type { SmsSender } from "./sms/sms-sender";

/**
 * A member holds exactly one of the organization roles. Better Auth accepts its
 * own default roles and comma-separated lists, which the role column rejects,
 * so a role change is refused as a bad request instead of a database error.
 */
const memberRoleChangeSchema = z.object({ role: z.enum(ORGANIZATION_ROLES) });

/** A Better Auth user write that leaves the picture alone or clears it. */
const imageNotChosenSchema = z.looseObject({ image: z.null().optional() });

/** Checks that run before every Better Auth endpoint. */
export function createBeforeHook({
  database,
  smsSender,
}: {
  database: DatabaseService;
  smsSender: SmsSender | null;
}) {
  return createAuthMiddleware(async (ctx) => {
    await assertPhoneVerificationAllowed(ctx, smsSender);
    await assertOrganizationWritable(ctx, database);
    await assertAdminMayActOnTarget(ctx, database);

    if (
      ctx.path === "/organization/update-member-role" &&
      !memberRoleChangeSchema.safeParse(ctx.body).success
    ) {
      throw new APIError("BAD_REQUEST", {
        message: `Role must be one of: ${ORGANIZATION_ROLES.join(", ")}`,
      });
    }

    if (ctx.path === "/update-user" || ctx.path === "/sign-up/email") {
      assertImageNotChosen(ctx);
    }
  });
}

/**
 * Users set their picture only through the profile picture endpoints, which
 * keep it in Roadvant's own storage. A URL of the user's choosing would be
 * loaded by everyone who sees them, revealing those viewers to its host.
 */
function assertImageNotChosen(ctx: Parameters<typeof getSessionFromCtx>[0]) {
  if (!imageNotChosenSchema.safeParse(ctx.body).success) {
    throw new APIError("BAD_REQUEST", {
      message: "Set a profile picture by uploading it.",
    });
  }
}
