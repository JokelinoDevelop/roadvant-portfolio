import { randomUUID } from "node:crypto";

import {
  deliveries,
  memberCustomerAccess,
  members,
  users,
} from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createIntegrationDeliveryOrganization } from "../helpers/database-harness";

async function createUser(name: string) {
  const [user] = await db
    .insert(users)
    .values({ name, email: `${randomUUID()}@notifications.test` })
    .returning({ id: users.id });

  if (!user) {
    throw new Error("User fixture was not created");
  }

  return user.id;
}

/**
 * An organization whose owner and a second member can read deliveries, with
 * one open delivery. The second member sees all customers, as a member does
 * when the organization does not use teams.
 */
export async function createNotificationOrganization(
  status: "awaiting_driver" | "active" = "active"
) {
  const owner = await createIntegrationDeliveryOrganization();
  const memberId = await createUser("Dispatcher Dee");

  await db.insert(members).values([
    {
      organizationId: owner.organizationId,
      userId: owner.userId,
      role: "owner",
    },
    {
      organizationId: owner.organizationId,
      userId: memberId,
      role: "dispatcher",
    },
  ]);

  await db.insert(memberCustomerAccess).values({
    organizationId: owner.organizationId,
    userId: memberId,
    access: "all",
  });

  const [delivery] = await db
    .insert(deliveries)
    .values({
      organizationId: owner.organizationId,
      customerId: owner.customerId,
      createdBy: owner.userId,
      loadNumber: `L-${randomUUID().slice(0, 8)}`,
      status,
    })
    .returning();

  if (!delivery) {
    throw new Error("Delivery fixture was not created");
  }

  return {
    organizationId: owner.organizationId,
    ownerId: owner.userId,
    memberId,
    delivery,
  };
}
