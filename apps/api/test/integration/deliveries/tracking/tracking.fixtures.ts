import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { deliveries, driverRequests } from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createIntegrationDeliveryOrganization } from "../../helpers/database-harness";

export async function createTrackingAssignment(driverId?: string) {
  const owner = await createIntegrationDeliveryOrganization();
  const actualDriverId = driverId ?? owner.userId;

  const [delivery] = await db
    .insert(deliveries)
    .values({
      organizationId: owner.organizationId,
      customerId: owner.customerId,
      createdBy: owner.userId,
      loadNumber: randomUUID(),
      status: "active",
    })
    .returning();

  if (!delivery) {
    throw new Error("Missing delivery fixture");
  }

  const [request] = await db
    .insert(driverRequests)
    .values({
      deliveryId: delivery.id,
      email: "driver@tracking.test",
      senderId: owner.userId,
      matchedUserId: actualDriverId,
      acceptedBy: actualDriverId,
      acceptedAt: new Date(),
      state: "accepted",
    })
    .returning();

  if (!request) {
    throw new Error("Missing assignment fixture");
  }

  return {
    id: randomUUID(),
    organizationId: owner.organizationId,
    deliveryId: delivery.id,
    requestId: request.id,
    driverId: actualDriverId,
    installationId: randomUUID(),
    serverStartedAt: new Date("2026-10-29T12:00:00Z"),
    clientStartedAt: new Date("2026-10-29T11:59:00Z"),
  };
}

export function insertTrackingSession(
  input: Awaited<ReturnType<typeof createTrackingAssignment>>
) {
  return db.execute(sql`
    INSERT INTO delivery_tracking_sessions
      (id, organization_id, delivery_id, request_id, driver_id, installation_id, server_started_at, client_started_at)
    VALUES (${input.id}, ${input.organizationId}, ${input.deliveryId}, ${input.requestId}, ${input.driverId}, ${input.installationId}, ${input.serverStartedAt.toISOString()}, ${input.clientStartedAt.toISOString()})
  `);
}

// Coordinate database transactions without timing assumptions.
export function trackingGate() {
  let complete: () => void;

  // oxlint-disable-next-line promise/avoid-new -- Tests need an externally released transaction gate.
  const promise = new Promise<void>((resolve) => {
    complete = resolve;
  });

  return { promise, resolve: () => complete() };
}
