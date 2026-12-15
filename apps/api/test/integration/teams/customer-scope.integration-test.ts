import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { ORGANIZATION_ROLES } from "@roadvant/shared/organization-permissions";
import type { OrganizationRole } from "@roadvant/shared/organization-permissions";
import type { CustomerAccess } from "@roadvant/shared/teams";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  deliveries,
  memberCustomerAccess,
  members,
  teamCustomers,
  teamMembers,
  teams,
  users,
} from "@/core/database/schemas";
import { CustomerScopeRepository } from "@/teams/customer-scope/customer-scope.repository";
import { CustomerScopeService } from "@/teams/customer-scope/customer-scope.service";
import { memberCanSeeCustomer } from "@/teams/customer-scope/customer-scope.sql";

import { db } from "../../helpers/test-database";
import {
  createIntegrationCustomer,
  createIntegrationOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

type Placement = "no team" | "team with the customer" | "team without it";

type StoredAccess = CustomerAccess | "no row";

const ACCESS: StoredAccess[] = ["all", "teams", "no row"];

const PLACEMENTS: Placement[] = [
  "no team",
  "team with the customer",
  "team without it",
];

/** The rule the plan states, independent of the SQL. */
function expectedVisible(
  role: OrganizationRole,
  access: StoredAccess,
  placement: Placement
) {
  if (role === "owner" || role === "manager" || access === "all") {
    return true;
  }

  return placement === "team with the customer";
}

const cases = ORGANIZATION_ROLES.flatMap((role) =>
  ACCESS.flatMap((access) =>
    PLACEMENTS.map((placement) => ({ role, access, placement }))
  )
);

describe("customer scope rule (integration)", () => {
  let moduleRef: TestingModule;
  let scopes: CustomerScopeService;
  let organizationId: string;
  let customerId: string;
  let deliveryId: string;
  const userFor = new Map<string, string>();

  beforeAll(async () => {
    await resetIntegrationDatabase();

    moduleRef = await createRepositoryTestModule([
      CustomerScopeRepository,
      CustomerScopeService,
    ]);

    scopes = moduleRef.get(CustomerScopeService);

    const organization = await createIntegrationOrganization();
    ({ organizationId } = organization);

    const customer = await createIntegrationCustomer(
      organizationId,
      organization.userId
    );

    customerId = customer.id;

    const otherCustomer = await createIntegrationCustomer(
      organizationId,
      organization.userId
    );

    const [delivery] = await db
      .insert(deliveries)
      .values({
        organizationId,
        customerId,
        loadNumber: "SCOPE-1",
        createdBy: organization.userId,
      })
      .returning({ id: deliveries.id });

    if (!delivery) {
      throw new Error("Delivery fixture was not created");
    }

    deliveryId = delivery.id;

    const [withCustomer, withoutCustomer] = await db
      .insert(teams)
      .values([
        { organizationId, name: "With", createdBy: organization.userId },
        { organizationId, name: "Without", createdBy: organization.userId },
      ])
      .returning({ id: teams.id });

    if (!withCustomer || !withoutCustomer) {
      throw new Error("Team fixtures were not created");
    }

    await db.insert(teamCustomers).values([
      { organizationId, teamId: withCustomer.id, customerId },
      {
        organizationId,
        teamId: withoutCustomer.id,
        customerId: otherCustomer.id,
      },
    ]);

    const fixtures = cases.map((testCase) => ({
      ...testCase,
      key: `${testCase.role}|${testCase.access}|${testCase.placement}`,
      userId: randomUUID(),
    }));

    for (const { key, userId } of fixtures) {
      userFor.set(key, userId);
    }

    await db.insert(users).values(
      fixtures.map(({ key, userId }) => ({
        id: userId,
        name: key,
        email: `${userId}@scope.roadvant.test`,
      }))
    );

    await db.insert(members).values(
      fixtures.map(({ role, userId }) => ({
        organizationId,
        userId,
        // The one-owner index allows a single owner, so owner cases start as
        // managers and the case itself promotes its member.
        role: role === "owner" ? ("manager" as const) : role,
      }))
    );

    const accessRows = fixtures.flatMap(({ access, userId }) =>
      access === "no row" ? [] : [{ organizationId, userId, access }]
    );

    await db.insert(memberCustomerAccess).values(accessRows);

    const placements = fixtures.flatMap(({ placement, userId }) => {
      if (placement === "no team") {
        return [];
      }

      const teamId =
        placement === "team with the customer"
          ? withCustomer.id
          : withoutCustomer.id;

      return [{ organizationId, userId, teamId }];
    });

    await db.insert(teamMembers).values(placements);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it.each(cases)(
    "$role with access $access on $placement",
    async ({ role, access, placement }) => {
      const userId = userFor.get(`${role}|${access}|${placement}`);

      if (!userId) {
        throw new Error("Missing user");
      }

      if (role === "owner") {
        await db
          .update(members)
          .set({ role: "manager" })
          .where(
            and(
              eq(members.organizationId, organizationId),
              eq(members.role, "owner")
            )
          );

        await db
          .update(members)
          .set({ role: "owner" })
          .where(
            and(
              eq(members.organizationId, organizationId),
              eq(members.userId, userId)
            )
          );
      }

      const expected = expectedVisible(role, access, placement);

      const scope = await scopes.resolve(organizationId, userId);

      const [recipient] = await db
        .select({
          canSee: memberCanSeeCustomer(members, customerId).mapWith(Boolean),
        })
        .from(members)
        .where(
          and(
            eq(members.organizationId, organizationId),
            eq(members.userId, userId)
          )
        );

      expect({
        customer: await scopes.isCustomerVisible(
          scope,
          organizationId,
          customerId
        ),
        delivery: await scopes.isDeliveryVisible(
          scope,
          organizationId,
          deliveryId
        ),
        recipient: recipient?.canSee,
      }).toEqual({
        customer: expected,
        delivery: expected,
        recipient: expected,
      });
    }
  );

  it("gives someone who is not a member a scope that matches nothing", async () => {
    const outsider = randomUUID();

    const scope = await scopes.resolve(organizationId, outsider);

    expect(
      await scopes.isCustomerVisible(scope, organizationId, customerId)
    ).toBe(false);
  });
});
