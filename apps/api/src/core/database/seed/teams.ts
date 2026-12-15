import { and, eq, inArray } from "drizzle-orm";

import { offsetByHours } from "@/common/utils/date";
import type { DatabaseService } from "@/core/database/database.provider";
import {
  customers,
  invitationCustomerAccess,
  invitations,
  invitationTeams,
  memberCustomerAccess,
  teamActivityEvents,
  teamCustomers,
  teamMembers,
  teams,
} from "@/core/database/schemas";

import type { SeedActors } from "./actors";

type TeamsSeedTx = Pick<DatabaseService, "insert" | "select">;

/** Customers by name in one organization; every name must exist. */
async function customerIds(
  tx: TeamsSeedTx,
  organizationId: string,
  names: string[]
) {
  const rows = await tx
    .select({ id: customers.id, name: customers.name })
    .from(customers)
    .where(
      and(
        eq(customers.organizationId, organizationId),
        inArray(customers.name, names)
      )
    );

  return names.map((name) => {
    const row = rows.find((customer) => customer.name === name);

    if (!row) {
      throw new Error(`Seed customer ${name} is missing`);
    }

    return row;
  });
}

async function invitationId(tx: TeamsSeedTx, email: string) {
  const [row] = await tx
    .select({ id: invitations.id })
    .from(invitations)
    .where(eq(invitations.email, email));

  if (!row) {
    throw new Error(`Seed invitation for ${email} is missing`);
  }

  return row.id;
}

/**
 * Cedar Ridge Freight works in two desks. Olivia (broker) sees only the
 * Retail desk's customers; Marcus (manager) sits on the Food and paper desk
 * but, as a manager, still sees everything. Sophie (dispatcher) and Grace
 * (accounting) see every customer and are on no team. Granite State Hardware
 * is on no team. Blue River Logistics uses no teams.
 */
export async function seedTeams(
  tx: TeamsSeedTx,
  actors: SeedActors,
  now: Date
) {
  const organizationId = actors.organizations.primary;
  const createdBy = actors.admin.id;

  const [retail, foodAndPaper] = await tx
    .insert(teams)
    .values([
      {
        organizationId,
        name: "Retail desk",
        createdBy,
        createdAt: offsetByHours(now, -48),
        updatedAt: offsetByHours(now, -48),
      },
      {
        organizationId,
        name: "Food and paper desk",
        createdBy,
        createdAt: offsetByHours(now, -47),
        updatedAt: offsetByHours(now, -47),
      },
    ])
    .returning({ id: teams.id, name: teams.name });

  if (!(retail && foodAndPaper)) {
    throw new Error("Seed teams were not created");
  }

  const retailCustomers = await customerIds(tx, organizationId, [
    "Hearthland Retail Supply",
    "Prairie Home Supply",
    "Riverbend Appliance Co.",
    "Gulf Coast Building Products",
  ]);

  const foodAndPaperCustomers = await customerIds(tx, organizationId, [
    "Pacific Shelf Foods",
    "Magnolia Paper Co.",
    "Ozark Fresh Foods",
    "Coastal Import Partners",
  ]);

  const assignments = [
    ...retailCustomers.map((customer) => ({ team: retail, customer })),
    ...foodAndPaperCustomers.map((customer) => ({
      team: foodAndPaper,
      customer,
    })),
  ];

  await tx.insert(teamCustomers).values(
    assignments.map(({ team, customer }) => ({
      organizationId,
      teamId: team.id,
      customerId: customer.id,
    }))
  );

  await tx.insert(teamMembers).values([
    { organizationId, teamId: retail.id, userId: actors.broker.id },
    { organizationId, teamId: foodAndPaper.id, userId: actors.manager.id },
  ]);

  await tx.insert(memberCustomerAccess).values([
    { organizationId, userId: actors.broker.id, access: "teams" },
    { organizationId, userId: actors.dispatcher.id, access: "all" },
    { organizationId, userId: actors.accounting.id, access: "all" },
  ]);

  // The open dispatcher invitation joins the Food and paper desk; the lapsed
  // broker invitation would have joined the Retail desk.
  const priya = await invitationId(tx, "priya.shah@cedarridge.test");
  const jordan = await invitationId(tx, "jordan.lee@cedarridge.test");

  await tx.insert(invitationCustomerAccess).values([
    { invitationId: priya, access: "teams" },
    { invitationId: jordan, access: "teams" },
  ]);

  await tx.insert(invitationTeams).values([
    { invitationId: priya, organizationId, teamId: foodAndPaper.id },
    { invitationId: jordan, organizationId, teamId: retail.id },
  ]);

  const events = await tx
    .insert(teamActivityEvents)
    .values([
      {
        organizationId,
        actorId: createdBy,
        occurredAt: offsetByHours(now, -48),
        details: {
          kind: "team_created",
          teamId: retail.id,
          teamName: retail.name,
        },
      },
      {
        organizationId,
        actorId: createdBy,
        occurredAt: offsetByHours(now, -47),
        details: {
          kind: "team_created",
          teamId: foodAndPaper.id,
          teamName: foodAndPaper.name,
        },
      },
      ...assignments.map(({ team, customer }, index) => ({
        organizationId,
        actorId: createdBy,
        occurredAt: offsetByHours(now, -46 + index * 0.5),
        details: {
          kind: "customer_assigned" as const,
          teamId: team.id,
          teamName: team.name,
          customerId: customer.id,
          customerName: customer.name,
        },
      })),
      {
        organizationId,
        actorId: createdBy,
        occurredAt: offsetByHours(now, -40),
        details: {
          kind: "member_added",
          teamId: retail.id,
          teamName: retail.name,
          userId: actors.broker.id,
          memberName: "Olivia Bennett",
        },
      },
      {
        organizationId,
        actorId: createdBy,
        occurredAt: offsetByHours(now, -39),
        details: {
          kind: "member_access_changed",
          userId: actors.broker.id,
          memberName: "Olivia Bennett",
          from: "all",
          to: "teams",
        },
      },
    ])
    .returning({ id: teamActivityEvents.id });

  return { teams: 2, teamActivityEvents: events.length };
}
