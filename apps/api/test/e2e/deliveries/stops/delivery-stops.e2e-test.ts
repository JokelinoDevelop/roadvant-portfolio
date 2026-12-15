import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";
import type { Response } from "supertest";

import { deliveries, deliveryStops } from "@/core/database/schemas";
import type { DeliveryDetailResponseInput } from "@/deliveries/delivery/dto/delivery-read.dto";

import { db } from "../../../helpers/test-database";
import { createAdminOrganization } from "../../helpers/admin-organization";
import { createE2eApp } from "../../helpers/app-harness";
import { createE2eCustomer } from "../../helpers/customer";
import { stubMemberRole } from "../../helpers/member-role-stub";
import { resetE2eState } from "../../helpers/reset-state";

function expectPublicDetail(body: DeliveryDetailResponseInput) {
  expect(body).not.toHaveProperty("eligibleActions");
  expect(body).not.toHaveProperty("capabilities");
  expect(body).not.toHaveProperty("canManageDelivery");
}

describe("delivery stop plans (e2e)", () => {
  let app: INestApplication;
  let customerId: string;
  let brokerCookie: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
    const organization = await createAdminOrganization(app, "delivery-test");
    brokerCookie = organization.ownerCookie;
    const customer = await createE2eCustomer(app, brokerCookie);
    customerId = customer.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it("gives the broker each stop's geocoded position as one pair, null until resolved", async () => {
    const delivery = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({ customerId, loadNumber: `LOAD-COORDS-${Date.now()}` })
      .expect(201);

    const planned = await request(app.getHttpServer())
      .put(`/api/v1/deliveries/${delivery.body.id}/stops`)
      .set("Cookie", brokerCookie)
      .send({
        stops: [
          { type: "pickup", locationName: "Origin", timeZone: "Europe/Skopje" },
          {
            type: "dropoff",
            locationName: "Destination",
            timeZone: "Europe/Skopje",
          },
        ],
      })
      .expect(200);

    const [pickup] = planned.body.stops;

    await db
      .update(deliveryStops)
      .set({ latitude: 41.9981, longitude: 21.4254, geocodeStatus: "resolved" })
      .where(eq(deliveryStops.id, pickup.id));

    const detail = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${delivery.body.id}`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(
      detail.body.stops.map(
        (stop: { coordinates: unknown }) => stop.coordinates
      )
    ).toStrictEqual([{ latitude: 41.9981, longitude: 21.4254 }, null]);

    expect(detail.body.nextStop.coordinates).toStrictEqual({
      latitude: 41.9981,
      longitude: 21.4254,
    });

    // Raw columns never leak beside the allow-listed pair.
    expect(detail.body.stops[0]).not.toHaveProperty("latitude");
    expect(detail.body.stops[0]).not.toHaveProperty("geocodeStatus");
  });

  it("reorders existing stops while preserving their IDs", async () => {
    const delivery = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({ customerId, loadNumber: `LOAD-STOPS-${Date.now()}` })
      .expect(201);

    const baseline = new Date("2000-01-01T00:00:00.000Z");

    await db
      .update(deliveries)
      .set({ updatedAt: baseline })
      .where(eq(deliveries.id, delivery.body.id));

    const added = await request(app.getHttpServer())
      .put(`/api/v1/deliveries/${delivery.body.id}/stops`)
      .set("Cookie", brokerCookie)
      .send({
        stops: [
          { type: "pickup", locationName: "Origin", timeZone: "Europe/Skopje" },
          {
            type: "dropoff",
            locationName: "Destination",
            timeZone: "Europe/Skopje",
          },
        ],
      })
      .expect(200);

    expect(new Date(added.body.updatedAt).getTime()).toBeGreaterThan(
      baseline.getTime()
    );

    const [first, second] = added.body.stops;

    const reordered = await request(app.getHttpServer())
      .put(`/api/v1/deliveries/${delivery.body.id}/stops`)
      .set("Cookie", brokerCookie)
      .send({
        stops: [
          {
            id: second.id,
            type: second.type,
            locationName: second.locationName,
            timeZone: second.timeZone,
          },
          {
            id: first.id,
            type: first.type,
            locationName: first.locationName,
            timeZone: first.timeZone,
          },
        ],
      })
      .expect(200);

    expect(reordered.body.stops.map((stop: { id: string }) => stop.id)).toEqual(
      [second.id, first.id]
    );

    expect(new Date(reordered.body.updatedAt).getTime()).toBeGreaterThan(
      new Date(added.body.updatedAt).getTime()
    );

    expect(reordered.body).not.toHaveProperty("version");
  });

  it("creates a draft with an initial stop plan", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: `LOAD-INITIAL-${Date.now()}`,
        stops: [
          { type: "pickup", locationName: "Origin", timeZone: "Europe/Skopje" },
          {
            type: "dropoff",
            locationName: "Destination",
            timeZone: "Europe/Skopje",
          },
        ],
      })
      .expect(201);

    expect(
      response.body.stops.map((stop: { position: number }) => stop.position)
    ).toEqual([0, 1]);
  });

  it.each([
    "replace",
    "append",
    "update",
    "remove",
    "move",
    "milestone",
  ] as const)(
    "filters %s stop-operation detail after the operation persists",
    async (operation) => {
      const initialStops: {
        type: string;
        locationName?: string;
        timeZone: string;
      }[] = [];

      if (operation === "update" || operation === "remove") {
        initialStops.push({
          type: "pickup",
          locationName: "Origin",
          timeZone: "UTC",
        });
      } else if (operation === "move" || operation === "milestone") {
        initialStops.push(
          { type: "pickup", locationName: "Origin", timeZone: "UTC" },
          {
            type: "dropoff",
            locationName: "Destination",
            timeZone: "UTC",
          }
        );
      }

      const created = await request(app.getHttpServer())
        .post("/api/v1/deliveries")
        .set("Cookie", brokerCookie)
        .send({
          customerId,
          loadNumber: `LOAD-RESPONSE-${operation}-${Date.now()}`,
          stops: initialStops,
        })
        .expect(201);

      if (operation === "milestone") {
        await db
          .update(deliveries)
          .set({ status: "awaiting_driver" })
          .where(eq(deliveries.id, created.body.id));
      }

      const [first, second] = created.body.stops;

      const permissionSpy = stubMemberRole(app, created.body.organizationId, {
        role: "accounting",
      });

      try {
        let result: Response;

        switch (operation) {
          case "replace": {
            result = await request(app.getHttpServer())
              .put(`/api/v1/deliveries/${created.body.id}/stops`)
              .set("Cookie", brokerCookie)
              .send({
                stops: [
                  {
                    type: "pickup",
                    locationName: "Replaced Origin",
                    timeZone: "UTC",
                  },
                  {
                    type: "dropoff",
                    locationName: "Replaced Destination",
                    timeZone: "UTC",
                  },
                ],
              })
              .expect(200);

            break;
          }

          case "append": {
            result = await request(app.getHttpServer())
              .post(`/api/v1/deliveries/${created.body.id}/stops`)
              .set("Cookie", brokerCookie)
              .send({ type: "pickup", timeZone: "UTC" })
              .expect(201);

            break;
          }

          case "update": {
            result = await request(app.getHttpServer())
              .patch(`/api/v1/deliveries/${created.body.id}/stops/${first.id}`)
              .set("Cookie", brokerCookie)
              .send({ locationName: "Updated Origin" })
              .expect(200);

            break;
          }

          case "remove": {
            result = await request(app.getHttpServer())
              .delete(`/api/v1/deliveries/${created.body.id}/stops/${first.id}`)
              .set("Cookie", brokerCookie)
              .expect(200);

            break;
          }

          case "move": {
            result = await request(app.getHttpServer())
              .post(
                `/api/v1/deliveries/${created.body.id}/stops/${first.id}/move`
              )
              .set("Cookie", brokerCookie)
              .send({ direction: "down" })
              .expect(200);

            break;
          }

          case "milestone": {
            result = await request(app.getHttpServer())
              .put(
                `/api/v1/deliveries/${created.body.id}/stops/${first.id}/milestones/arrival`
              )
              .set("Cookie", brokerCookie)
              .send({ value: "2026-09-23T10:00:00.000Z" })
              .expect(200);

            break;
          }

          default: {
            throw new Error(`Unexpected operation: ${operation}`);
          }
        }

        expect(result.body.allowedActions).toStrictEqual([]);
        expectPublicDetail(result.body);

        if (operation === "replace") {
          expect(
            result.body.stops.map(
              (stop: { locationName: string }) => stop.locationName
            )
          ).toEqual(["Replaced Origin", "Replaced Destination"]);
        } else if (operation === "append") {
          expect(result.body.stops).toHaveLength(1);
          expect(result.body.stops[0]).toMatchObject({ type: "pickup" });
        } else if (operation === "update") {
          expect(result.body.stops[0].locationName).toBe("Updated Origin");
        } else if (operation === "remove") {
          expect(result.body.stops).toHaveLength(0);
        } else if (operation === "move") {
          expect(
            result.body.stops.map((stop: { id: string }) => stop.id)
          ).toEqual([second.id, first.id]);
        } else {
          expect(result.body.stops[0].arrivedAt).toBe(
            "2026-09-23T10:00:00.000Z"
          );
        }

        const fresh = await request(app.getHttpServer())
          .get(`/api/v1/deliveries/${created.body.id}`)
          .set("Cookie", brokerCookie)
          .expect(200);

        expect(fresh.body.allowedActions).toStrictEqual([]);
        expectPublicDetail(fresh.body);

        if (operation === "update") {
          expect(fresh.body.stops[0].locationName).toBe("Updated Origin");
        }
      } finally {
        permissionSpy.mockRestore();
      }
    }
  );

  it("normalizes initial stops and keeps an equivalent replacement as a no-op", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: `LOAD-NORMALIZED-${Date.now()}`,
        stops: [
          {
            type: "pickup",
            locationName: "Origin",
            city: "Skopje",
            country: "MK",
            region: null,
            appointmentStart: "2026-09-24T09:00:00.000Z",
          },
          {
            type: "dropoff",
            locationName: "Destination",
            city: "Ohrid",
            country: "MK",
          },
        ],
      })
      .expect(201);

    const [pickup, dropoff] = created.body.stops;

    expect(pickup).toMatchObject({
      locationName: "Origin",
      street: null,
      region: null,
      postalCode: null,
      timeZone: "UTC",
      appointmentStart: "2026-09-24T09:00:00.000Z",
      appointmentEnd: null,
      instructions: null,
    });

    expect(dropoff.timeZone).toBe("UTC");

    const baseline = new Date("2000-01-01T00:00:00.000Z");

    await db
      .update(deliveries)
      .set({ updatedAt: baseline })
      .where(eq(deliveries.id, created.body.id));

    const unchanged = await request(app.getHttpServer())
      .put(`/api/v1/deliveries/${created.body.id}/stops`)
      .set("Cookie", brokerCookie)
      .send({
        stops: [
          {
            id: pickup.id,
            type: "pickup",
            locationName: "Origin",
            city: "Skopje",
            country: "MK",
            appointmentStart: "2026-09-24T09:00:00Z",
          },
          {
            id: dropoff.id,
            type: "dropoff",
            locationName: "Destination",
            city: "Ohrid",
            country: "MK",
          },
        ],
      })
      .expect(200);

    expect(unchanged.body).not.toHaveProperty("version");
    expect(unchanged.body.updatedAt).toBe(baseline.toISOString());

    expect(unchanged.body.stops[0].appointmentStart).toBe(
      "2026-09-24T09:00:00.000Z"
    );
  });

  it("rejects stale plans that reference milestone-bearing, archived, or foreign stops", async () => {
    const first = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: `LOAD-STALE-STOPS-${Date.now()}`,
        stops: [
          { type: "pickup", locationName: "Origin", timeZone: "UTC" },
          {
            type: "dropoff",
            locationName: "Destination",
            timeZone: "UTC",
          },
        ],
      })
      .expect(201);

    const [origin, destination] = first.body.stops;

    const foreign = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: `LOAD-FOREIGN-STOP-${Date.now()}`,
        stops: [{ type: "pickup", locationName: "Foreign", timeZone: "UTC" }],
      })
      .expect(201);

    const [foreignStop] = foreign.body.stops;

    await db
      .update(deliveries)
      .set({ status: "awaiting_driver" })
      .where(eq(deliveries.id, first.body.id));

    await request(app.getHttpServer())
      .put(
        `/api/v1/deliveries/${first.body.id}/stops/${origin.id}/milestones/arrival`
      )
      .set("Cookie", brokerCookie)
      .send({ value: "2026-09-23T10:00:00.000Z" })
      .expect(200);

    const keptDestination = {
      id: destination.id,
      locationName: destination.locationName,
      timeZone: destination.timeZone,
      type: destination.type,
    };

    await request(app.getHttpServer())
      .put(`/api/v1/deliveries/${first.body.id}/stops`)
      .set("Cookie", brokerCookie)
      .send({ stops: [keptDestination] })
      .expect(409);

    await request(app.getHttpServer())
      .put(
        `/api/v1/deliveries/${first.body.id}/stops/${origin.id}/milestones/arrival`
      )
      .set("Cookie", brokerCookie)
      .send({ value: null })
      .expect(200);

    await request(app.getHttpServer())
      .put(`/api/v1/deliveries/${first.body.id}/stops`)
      .set("Cookie", brokerCookie)
      .send({ stops: [keptDestination] })
      .expect(200);

    await request(app.getHttpServer())
      .put(`/api/v1/deliveries/${first.body.id}/stops`)
      .set("Cookie", brokerCookie)
      .send({
        stops: [
          {
            id: origin.id,
            locationName: origin.locationName,
            timeZone: origin.timeZone,
            type: origin.type,
          },
          keptDestination,
        ],
      })
      .expect(409);

    await request(app.getHttpServer())
      .put(`/api/v1/deliveries/${first.body.id}/stops`)
      .set("Cookie", brokerCookie)
      .send({
        stops: [
          {
            id: foreignStop.id,
            locationName: foreignStop.locationName,
            timeZone: foreignStop.timeZone,
            type: foreignStop.type,
          },
        ],
      })
      .expect(409);
  });
});
