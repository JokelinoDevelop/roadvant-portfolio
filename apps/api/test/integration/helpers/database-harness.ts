import { randomUUID } from "node:crypto";

import type { Provider } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { TestingModule } from "@nestjs/testing";
import { reset } from "drizzle-seed";

import { CoreClsModule } from "@/core/cls/cls.module";
import * as schema from "@/core/database/schemas";
import { customers, organizations, users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";

export async function resetIntegrationDatabase(): Promise<void> {
  await reset(db, schema);
}

export async function createIntegrationOrganization(): Promise<{
  organizationId: string;
  userId: string;
}> {
  const id = randomUUID();

  const [user] = await db
    .insert(users)
    .values({
      name: `Integration user ${id}`,
      email: `${id}@integration.roadvant.test`,
    })
    .returning({ id: users.id });

  if (!user) {
    throw new Error("Integration user fixture was not created");
  }

  const [organization] = await db
    .insert(organizations)
    .values({
      name: `Integration organization ${id}`,
      slug: `integration-${id}`,
    })
    .returning({ id: organizations.id });

  if (!organization) {
    throw new Error("Integration organization fixture was not created");
  }

  return { organizationId: organization.id, userId: user.id };
}

export function createRepositoryTestModule(
  repositories: Provider[]
): Promise<TestingModule> {
  // TransactionHost's Drizzle type exceeds TypeScript's mock depth, and
  // vitest-mock-extended recursively proxies every nested object on `tx`.
  // Provide the real connection through CLS without starting the full app.
  return Test.createTestingModule({
    imports: [CoreClsModule],
    providers: repositories,
  }).compile();
}

export function createIntegrationCustomer(
  organizationId: string,
  userId: string
) {
  return db
    .insert(customers)
    .values({
      name: "Integration customer",
      organizationId,
      createdBy: userId,
    })
    .returning()
    .then(([customer]) => {
      if (!customer) {
        throw new Error("Integration customer fixture was not created");
      }

      return customer;
    });
}

export async function createIntegrationDeliveryOrganization() {
  const owner = await createIntegrationOrganization();

  const customer = await createIntegrationCustomer(
    owner.organizationId,
    owner.userId
  );

  return { ...owner, customerId: customer.id };
}
