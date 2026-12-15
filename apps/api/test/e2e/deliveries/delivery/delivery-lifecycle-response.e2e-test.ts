import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import { deliveries, deliveryStops } from "@/core/database/schemas";
import { DeliveryQueriesService } from "@/deliveries/delivery/delivery-queries.service";

import { db } from "../../../helpers/test-database";
import { createAdminOrganization } from "../../helpers/admin-organization";
import { createE2eApp } from "../../helpers/app-harness";
import { createE2eCustomer } from "../../helpers/customer";
import { resetE2eState } from "../../helpers/reset-state";

describe("broker lifecycle response atomicity", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(["complete", "cancel"] as const)(
    "rolls back %s when the response cannot be assembled and allows retry",
    async (action) => {
      const { ownerCookie } = await createAdminOrganization(
        app,
        "lifecycle-response"
      );

      const customer = await createE2eCustomer(app, ownerCookie);

      const created = await request(app.getHttpServer())
        .post("/api/v1/deliveries")
        .set("Cookie", ownerCookie)
        .send({
          customerId: customer.id,
          loadNumber: `RESPONSE-${action}`,
          stops: [
            { type: "pickup", timeZone: "UTC" },
            { type: "dropoff", timeZone: "UTC" },
          ],
        })
        .expect(201);

      await db
        .update(deliveries)
        .set({ status: "awaiting_driver" })
        .where(eq(deliveries.id, created.body.id));

      await db
        .update(deliveryStops)
        .set({ arrivedAt: new Date(), departedAt: new Date() })
        .where(eq(deliveryStops.deliveryId, created.body.id));

      const before = await db
        .select()
        .from(deliveries)
        .where(eq(deliveries.id, created.body.id));

      const projection = vi
        .spyOn(app.get(DeliveryQueriesService), "get")
        .mockRejectedValueOnce(new Error("Lifecycle response unavailable"));

      const path = `/api/v1/deliveries/${created.body.id}/${action}`;

      try {
        await request(app.getHttpServer())
          .post(path)
          .set("Cookie", ownerCookie)
          .expect(500);

        const after = await db
          .select()
          .from(deliveries)
          .where(eq(deliveries.id, created.body.id));

        expect(after).toEqual(before);
      } finally {
        projection.mockRestore();
      }

      const retried = await request(app.getHttpServer())
        .post(path)
        .set("Cookie", ownerCookie)
        .expect(200);

      expect(retried.body.status).toBe(
        action === "complete" ? "completed" : "cancelled"
      );
    }
  );
});
