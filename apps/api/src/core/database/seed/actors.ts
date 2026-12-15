import { createSeedInvitations } from "@/core/database/seed/invitations";
import { createSeedOrganizations } from "@/core/database/seed/organizations";
import { createSeedUsers, SEED_USERS } from "@/core/database/seed/users";
import type { SeedPeople } from "@/core/database/seed/users";

import { seedLegalAcceptances } from "./legal-acceptances";

export type SeedActors = SeedPeople & {
  organizations: { primary: string; secondary: string };
  organizationSlugs: { primary: string; secondary: string };
  rowCounts: {
    users: number;
    accounts: number;
    organizations: number;
    members: number;
    invitations: number;
    legalAcceptances: number;
  };
};

export async function createSeedActors(
  now: Date,
  demoPassword: string
): Promise<SeedActors> {
  const people = await createSeedUsers(demoPassword);
  const organizations = await createSeedOrganizations(people, now);

  const legalAcceptanceCount = await seedLegalAcceptances(people, now);

  const invitationCount = await createSeedInvitations(
    people,
    organizations,
    now
  );

  return {
    ...people,
    organizations: organizations.ids,
    organizationSlugs: organizations.slugs,
    rowCounts: {
      users: SEED_USERS.length + 1,
      accounts: SEED_USERS.length + 1,
      organizations: 2,
      members: organizations.memberCount,
      invitations: invitationCount,
      legalAcceptances: legalAcceptanceCount,
    },
  };
}
