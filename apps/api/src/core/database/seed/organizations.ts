import { inArray } from "drizzle-orm";

import { auth } from "@/auth/auth.cli";
import { offsetByHours } from "@/common/utils/date";
import { cliDatabase as db } from "@/core/database/cli-database";
import { members, organizations } from "@/core/database/schemas";
import type { SeedPeople } from "@/core/database/seed/users";

/**
 * A year: older than every relative timestamp in the seed. The primary
 * organization's founding date is the seed moment minus this age, which is
 * how `pnpm db:seed:refresh` finds when the seed ran.
 */
export const ORGANIZATION_AGE_HOURS = 365 * 24;

export const PRIMARY_ORGANIZATION_SLUG = "cedar-ridge-freight";

export type SeedOrganizations = {
  ids: { primary: string; secondary: string };
  slugs: { primary: string; secondary: string };
  memberCount: number;
};

export async function createSeedOrganizations(
  people: SeedPeople,
  now: Date
): Promise<SeedOrganizations> {
  const primary = await auth.api.createOrganization({
    body: {
      keepCurrentActiveOrganization: true,
      name: "Cedar Ridge Freight",
      slug: PRIMARY_ORGANIZATION_SLUG,
      userId: people.admin.id,
    },
  });

  const secondary = await auth.api.createOrganization({
    body: {
      keepCurrentActiveOrganization: true,
      name: "Blue River Logistics",
      slug: "blue-river-logistics",
      userId: people.broker.id,
    },
  });

  if (!(primary?.id && secondary?.id)) {
    throw new Error("Better Auth did not create both demo organizations");
  }

  // Founded well before any seeded membership, invitation or load.
  await db
    .update(organizations)
    .set({ createdAt: offsetByHours(now, -ORGANIZATION_AGE_HOURS) })
    .where(inArray(organizations.id, [primary.id, secondary.id]));

  const addedMembers = await db
    .insert(members)
    .values([
      {
        createdAt: offsetByHours(now, -4),
        organizationId: primary.id,
        role: "broker",
        userId: people.broker.id,
      },
      {
        createdAt: offsetByHours(now, -3),
        organizationId: primary.id,
        role: "manager",
        userId: people.manager.id,
      },
      {
        createdAt: offsetByHours(now, -2),
        organizationId: secondary.id,
        role: "manager",
        userId: people.manager.id,
      },
      {
        createdAt: offsetByHours(now, -1),
        organizationId: primary.id,
        role: "dispatcher",
        userId: people.dispatcher.id,
      },
      {
        createdAt: offsetByHours(now, -1),
        organizationId: primary.id,
        role: "accounting",
        userId: people.accounting.id,
      },
    ])
    .returning({ id: members.id });

  return {
    ids: { primary: primary.id, secondary: secondary.id },
    slugs: { primary: primary.slug, secondary: secondary.slug },
    memberCount: addedMembers.length + 2,
  };
}
