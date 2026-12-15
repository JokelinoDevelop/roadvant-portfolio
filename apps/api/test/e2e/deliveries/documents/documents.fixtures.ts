import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import {
  customers,
  deliveries,
  driverRequests,
  organizations,
  users,
} from "@/core/database/schemas";

import type { FakeObjectStorage } from "../../../helpers/fake-object-storage";
import { db } from "../../../helpers/test-database";

const uploadResponseSchema = z.object({
  documentId: z.uuid(),
  upload: z.object({ url: z.url() }),
});

const PDF = { contentType: "application/pdf", byteSize: 4096 };

/** Registers a document, stores its object as the browser would, and finalizes it. */
export async function uploadDocument(
  app: INestApplication,
  storage: FakeObjectStorage,
  cookie: string,
  deliveryId: string,
  overrides: { displayName?: string; kind?: string } = {}
) {
  const { documentId } = await requestUpload(
    app,
    cookie,
    deliveryId,
    overrides
  );

  storage.put(storageKeyOf(storage, documentId), PDF);

  await request(app.getHttpServer())
    .post(`/api/v1/deliveries/${deliveryId}/documents/${documentId}/finalize`)
    .set("Cookie", cookie)
    .expect(200);

  return documentId;
}

export async function requestUpload(
  app: INestApplication,
  cookie: string,
  deliveryId: string,
  overrides: { displayName?: string; kind?: string } = {}
) {
  const response = await request(app.getHttpServer())
    .post(`/api/v1/deliveries/${deliveryId}/documents`)
    .set("Cookie", cookie)
    .send({
      kind: overrides.kind ?? "rate_confirmation",
      displayName: overrides.displayName ?? "Rate con.pdf",
      ...PDF,
    })
    .expect(201);

  return uploadResponseSchema.parse(response.body);
}

/** The key the API signed an upload link for; the fake encodes it in the URL. */
export function storageKeyOf(storage: FakeObjectStorage, documentId: string) {
  const key = storage.uploadKeys.find((candidate) =>
    candidate.endsWith(`/${documentId}`)
  );

  if (!key) {
    throw new Error(`No upload link was issued for ${documentId}`);
  }

  return key;
}

/** A delivery of a second organization, created directly in the database. */
export async function createForeignDelivery(createdBy: string) {
  const [organization] = await db
    .insert(organizations)
    .values({ name: "Foreign Org", slug: `foreign-${randomUUID()}` })
    .returning();

  if (!organization) {
    throw new Error("Missing organization fixture");
  }

  const [customer] = await db
    .insert(customers)
    .values({
      name: "Foreign customer",
      organizationId: organization.id,
      createdBy,
    })
    .returning();

  if (!customer) {
    throw new Error("Missing customer fixture");
  }

  const [delivery] = await db
    .insert(deliveries)
    .values({
      organizationId: organization.id,
      customerId: customer.id,
      loadNumber: "FOREIGN-1",
      createdBy,
      status: "active",
    })
    .returning();

  if (!delivery) {
    throw new Error("Missing foreign delivery fixture");
  }

  return delivery;
}

/** Accepts the delivery for the driver directly; assignment rules are covered elsewhere. */
export async function acceptForDriver(deliveryId: string, email: string) {
  const [driver] = await db.select().from(users).where(eq(users.email, email));

  const [delivery] = await db
    .select()
    .from(deliveries)
    .where(eq(deliveries.id, deliveryId));

  if (!driver || !delivery) {
    throw new Error("Missing assignment fixtures");
  }

  await db
    .update(deliveries)
    .set({ status: "active" })
    .where(eq(deliveries.id, deliveryId));

  const [assignment] = await db
    .insert(driverRequests)
    .values({
      deliveryId,
      email,
      senderId: delivery.createdBy,
      matchedUserId: driver.id,
      acceptedBy: driver.id,
      acceptedAt: new Date(),
      state: "accepted",
    })
    .returning();

  if (!assignment) {
    throw new Error("Missing assignment fixture");
  }

  return assignment.id;
}
