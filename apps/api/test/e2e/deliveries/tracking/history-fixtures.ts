import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";

import {
  customers,
  deliveries,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  driverRequests,
  organizations,
  users,
} from "@/core/database/schemas";
import type { DeliveryTrackingSessionInsert } from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { signUpAsRegularUser } from "../../helpers/auth-helper";

/** Recorded history is inserted directly; ingestion rules are covered elsewhere. */
export const historyStartedAt = new Date("2026-11-01T08:00:00.000Z");

export function minutesAfterStart(minutes: number) {
  return new Date(historyStartedAt.getTime() + minutes * 60_000);
}

type HistoryHarness = {
  app: INestApplication;
  createDelivery: (loadNumber: string) => Promise<{ id: string }>;
};

async function organizationOf(deliveryId: string) {
  const [delivery] = await db
    .select()
    .from(deliveries)
    .where(eq(deliveries.id, deliveryId));

  if (!delivery) {
    throw new Error("Missing delivery fixture");
  }

  return delivery;
}

type PointFixture = {
  sequence: number;
  capturedAt: Date;
  id?: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number | null;
};

export function insertPoints(sessionId: string, points: PointFixture[]) {
  return db.insert(deliveryTrackingPoints).values(
    points.map((point) => ({
      id: point.id ?? randomUUID(),
      sessionId,
      sequence: point.sequence,
      clientCapturedAt: point.capturedAt,
      capturedAt: point.capturedAt,
      latitude: point.latitude ?? 41.99,
      longitude: point.longitude ?? 21.43,
      accuracy: point.accuracy === undefined ? 12.5 : point.accuracy,
    }))
  );
}

export async function createHistoryDriver(app: INestApplication, name: string) {
  const email = `${randomUUID()}@history.test`;
  await signUpAsRegularUser(app, email);

  const [driver] = await db
    .update(users)
    .set({ name })
    .where(eq(users.email, email))
    .returning();

  if (!driver) {
    throw new Error("Missing driver fixture");
  }

  return driver;
}

/** Inserts an accepted assignment and its session; earlier drivers withdrew. */
export async function createHistorySession(
  deliveryId: string,
  driver: { id: string; email: string },
  overrides: Partial<DeliveryTrackingSessionInsert> = {}
) {
  const delivery = await organizationOf(deliveryId);

  await db
    .update(driverRequests)
    .set({ state: "cancelled", cancelledAt: historyStartedAt })
    .where(eq(driverRequests.deliveryId, deliveryId));

  const [assignment] = await db
    .insert(driverRequests)
    .values({
      deliveryId,
      email: driver.email,
      senderId: delivery.createdBy,
      matchedUserId: driver.id,
      acceptedBy: driver.id,
      acceptedAt: historyStartedAt,
      state: "accepted",
    })
    .returning();

  if (!assignment) {
    throw new Error("Missing assignment fixture");
  }

  const [session] = await db
    .insert(deliveryTrackingSessions)
    .values({
      id: randomUUID(),
      organizationId: delivery.organizationId,
      deliveryId,
      requestId: assignment.id,
      driverId: driver.id,
      installationId: randomUUID(),
      serverStartedAt: historyStartedAt,
      clientStartedAt: historyStartedAt,
      endedAt: minutesAfterStart(60),
      endReason: "driver_stop",
      ...overrides,
    })
    .returning();

  if (!session) {
    throw new Error("Missing session fixture");
  }

  return session;
}

/** A delivery in a second organization the broker does not belong to. */
export async function createForeignOrganizationDelivery(
  harness: HistoryHarness
) {
  const seed = await harness.createDelivery("HISTORY-FOREIGN-SEED");
  const own = await organizationOf(seed.id);

  const [organization] = await db
    .insert(organizations)
    .values({ name: "Foreign History Org", slug: "foreign-history-org" })
    .returning();

  if (!organization) {
    throw new Error("Missing foreign organization fixture");
  }

  const [customer] = await db
    .insert(customers)
    .values({
      name: "Foreign customer",
      organizationId: organization.id,
      createdBy: own.createdBy,
    })
    .returning();

  if (!customer) {
    throw new Error("Missing foreign customer fixture");
  }

  const [delivery] = await db
    .insert(deliveries)
    .values({
      organizationId: organization.id,
      customerId: customer.id,
      loadNumber: "HISTORY-FOREIGN",
      createdBy: own.createdBy,
      status: "active",
    })
    .returning();

  if (!delivery) {
    throw new Error("Missing foreign delivery fixture");
  }

  return { foreignDeliveryId: delivery.id, ownDeliveryId: own.id };
}
