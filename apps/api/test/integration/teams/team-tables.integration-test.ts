import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import {
  memberCustomerAccess,
  members,
  teamCustomers,
  teamMembers,
  teams,
} from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import {
  createIntegrationCustomer,
  createIntegrationOrganization,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

async function organizationWithTeam() {
  const organization = await createIntegrationOrganization();

  await db.insert(members).values({
    organizationId: organization.organizationId,
    userId: organization.userId,
    role: "broker",
  });

  const customer = await createIntegrationCustomer(
    organization.organizationId,
    organization.userId
  );

  const [team] = await db
    .insert(teams)
    .values({
      organizationId: organization.organizationId,
      name: "North",
      createdBy: organization.userId,
    })
    .returning({ id: teams.id });

  if (!team) {
    throw new Error("Team fixture was not created");
  }

  return { ...organization, customerId: customer.id, teamId: team.id };
}

describe("team tables (integration)", () => {
  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  it("refuses to put another organization's member or customer on a team", async () => {
    const one = await organizationWithTeam();
    const two = await organizationWithTeam();

    await expect(
      db.insert(teamMembers).values({
        organizationId: one.organizationId,
        teamId: one.teamId,
        userId: two.userId,
      })
    ).rejects.toThrow();

    await expect(
      db.insert(teamCustomers).values({
        organizationId: one.organizationId,
        teamId: one.teamId,
        customerId: two.customerId,
      })
    ).rejects.toThrow();

    // Claiming the other organization's id does not help: the team is not theirs.
    await expect(
      db.insert(teamCustomers).values({
        organizationId: two.organizationId,
        teamId: one.teamId,
        customerId: two.customerId,
      })
    ).rejects.toThrow();

    await expect(
      db.insert(memberCustomerAccess).values({
        organizationId: one.organizationId,
        userId: two.userId,
        access: "all",
      })
    ).rejects.toThrow();
  });

  it("drops a member's teams and access when they leave the organization", async () => {
    const one = await organizationWithTeam();

    await db.insert(teamMembers).values({
      organizationId: one.organizationId,
      teamId: one.teamId,
      userId: one.userId,
    });

    await db.insert(memberCustomerAccess).values({
      organizationId: one.organizationId,
      userId: one.userId,
      access: "all",
    });

    await db
      .delete(members)
      .where(
        and(
          eq(members.organizationId, one.organizationId),
          eq(members.userId, one.userId)
        )
      );

    expect(await db.select().from(teamMembers)).toEqual([]);
    expect(await db.select().from(memberCustomerAccess)).toEqual([]);
  });

  it("removes a deleted team's memberships and customer assignments", async () => {
    const one = await organizationWithTeam();

    await db.insert(teamMembers).values({
      organizationId: one.organizationId,
      teamId: one.teamId,
      userId: one.userId,
    });

    await db.insert(teamCustomers).values({
      organizationId: one.organizationId,
      teamId: one.teamId,
      customerId: one.customerId,
    });

    await db.delete(teams).where(eq(teams.id, one.teamId));

    expect(await db.select().from(teamMembers)).toEqual([]);
    expect(await db.select().from(teamCustomers)).toEqual([]);
  });

  it("refuses a second team with the same name in any letter case", async () => {
    const one = await organizationWithTeam();

    await expect(
      db.insert(teams).values({
        organizationId: one.organizationId,
        name: "north",
        createdBy: one.userId,
      })
    ).rejects.toThrow();
  });
});
