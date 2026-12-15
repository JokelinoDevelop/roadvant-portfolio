import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import request from "supertest";

import {
  deliveryActivityEvents,
  deliveries,
  customers,
  organizations,
} from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

describe("delivery activity reads (e2e)", () => {
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    harness = await createDeliveriesHarness();
  });

  beforeEach(async () => {
    await harness.reset();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  it("returns activity with pagination metadata over HTTP", async () => {
    const { app, brokerCookie, createDelivery } = harness;
    const delivery = await createDelivery("ACTIVITY-HTTP-CONTRACT");
    const stopId = randomUUID();
    const occurredAt = new Date("2026-09-23T10:00:00.000Z");
    const newValue = "2026-09-23T09:30:00.000Z";

    await db.insert(deliveryActivityEvents).values({
      id: "milestone:activity-http-contract",
      deliveryId: delivery.id,
      occurredAt,
      actorId: null,
      details: {
        kind: "milestone",
        stopId,
        stopLabel: "",
        milestone: "arrival",
        oldValue: null,
        newValue,
      },
    });

    const response = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${delivery.id}/activity`)
      .set("Cookie", brokerCookie)
      .query({ page: 1, pageSize: 5 })
      .expect(200);

    expect(response.body).toEqual({
      data: [
        {
          id: "milestone:activity-http-contract",
          occurredAt: occurredAt.toISOString(),
          actorId: null,
          actorName: null,
          kind: "milestone",
          stopId,
          stopLabel: "",
          milestone: "arrival",
          oldValue: null,
          newValue,
        },
      ],
      meta: { page: 1, pageCount: 1, pageSize: 5, total: 1 },
    });
  });

  it("does not disclose activity for a delivery in another organization", async () => {
    const { app, brokerCookie, createDelivery } = harness;
    const ownDelivery = await createDelivery("ACTIVITY-READ-FOREIGN-SEED");

    const [own] = await db
      .select({ createdBy: deliveries.createdBy })
      .from(deliveries)
      .where(eq(deliveries.id, ownDelivery.id));

    if (!own) {
      throw new Error("Expected the seed delivery to exist");
    }

    const [organization] = await db
      .insert(organizations)
      .values({ name: "Foreign Activity Org", slug: "foreign-activity-org" })
      .returning({ id: organizations.id });

    if (!organization) {
      throw new Error("Expected the foreign organization to be created");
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
      throw new Error("Foreign customer fixture was not created");
    }

    const [foreignDelivery] = await db
      .insert(deliveries)
      .values({
        organizationId: organization.id,
        customerId: customer.id,
        loadNumber: "ACTIVITY-READ-FOREIGN",
        createdBy: own.createdBy,
      })
      .returning({ id: deliveries.id });

    if (!foreignDelivery) {
      throw new Error("Expected the foreign delivery to be created");
    }

    await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${foreignDelivery.id}/activity`)
      .set("Cookie", brokerCookie)
      .expect(404);
  });
});
