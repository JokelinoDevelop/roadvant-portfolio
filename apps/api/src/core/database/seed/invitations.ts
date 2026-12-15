import { offsetByHours } from "@/common/utils/date";
import { cliDatabase as db } from "@/core/database/cli-database";
import { invitations } from "@/core/database/schemas";

import type { SeedOrganizations } from "./organizations";
import type { SeedPeople } from "./users";

/** Better Auth's default invitation lifetime, which the app keeps. */
const INVITATION_LIFETIME_HOURS = 48;

/**
 * Team invitations, each for a role: open ones that team settings
 * lists, plus a lapsed and a withdrawn one that it hides. None names a seeded user, so
 * accepting one never collides with a membership.
 */
export async function createSeedInvitations(
  people: SeedPeople,
  organizations: SeedOrganizations,
  now: Date
) {
  const { primary, secondary } = organizations.ids;

  const rows = await db
    .insert(invitations)
    .values([
      {
        organizationId: primary,
        email: "priya.shah@cedarridge.test",
        role: "dispatcher",
        status: "pending",
        inviterId: people.admin.id,
        createdAt: offsetByHours(now, -3),
        expiresAt: offsetByHours(now, INVITATION_LIFETIME_HOURS - 3),
      },
      {
        organizationId: primary,
        email: "jordan.lee@cedarridge.test",
        role: "broker",
        status: "pending",
        inviterId: people.admin.id,
        createdAt: offsetByHours(now, -60),
        expiresAt: offsetByHours(now, INVITATION_LIFETIME_HOURS - 60),
      },
      {
        organizationId: primary,
        email: "alex.romero@cedarridge.test",
        role: "accounting",
        status: "canceled",
        inviterId: people.admin.id,
        createdAt: offsetByHours(now, -26),
        expiresAt: offsetByHours(now, INVITATION_LIFETIME_HOURS - 26),
      },
      {
        organizationId: secondary,
        email: "nina.costa@blueriver.test",
        role: "dispatcher",
        status: "pending",
        inviterId: people.broker.id,
        createdAt: offsetByHours(now, -2),
        expiresAt: offsetByHours(now, INVITATION_LIFETIME_HOURS - 2),
      },
    ])
    .returning({ id: invitations.id });

  return rows.length;
}
