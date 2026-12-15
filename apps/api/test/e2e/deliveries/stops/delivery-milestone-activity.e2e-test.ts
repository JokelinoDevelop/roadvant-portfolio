import { asc, eq } from "drizzle-orm";
import request from "supertest";

import {
  deliveryActivityEvents,
  deliveryStops,
  deliveries,
} from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

describe("delivery milestone activity writes (e2e)", () => {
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

  it("records changed milestones once and preserves the original stop label", async () => {
    const { app, brokerCookie, createDelivery } = harness;
    const delivery = await createDelivery("ACTIVITY-MILESTONE");

    await db
      .update(deliveries)
      .set({ status: "awaiting_driver" })
      .where(eq(deliveries.id, delivery.id));

    const stops = await db
      .select()
      .from(deliveryStops)
      .where(eq(deliveryStops.deliveryId, delivery.id))
      .orderBy(asc(deliveryStops.position));

    const [origin, destination] = stops;

    if (!(origin && destination)) {
      throw new Error("Expected both delivery stops to exist");
    }

    const milestoneUrl = `/api/v1/deliveries/${delivery.id}/stops/${origin.id}/milestones/arrival`;
    const firstValue = "2026-09-23T10:00:00.000Z";
    const correctedValue = "2026-09-23T10:05:00.000Z";

    await request(app.getHttpServer())
      .put(milestoneUrl)
      .set("Cookie", brokerCookie)
      .send({ value: firstValue })
      .expect(200);

    await request(app.getHttpServer())
      .put(milestoneUrl)
      .set("Cookie", brokerCookie)
      .send({ value: firstValue })
      .expect(200);

    await request(app.getHttpServer())
      .put(milestoneUrl)
      .set("Cookie", brokerCookie)
      .send({ value: correctedValue })
      .expect(200);

    await request(app.getHttpServer())
      .put(milestoneUrl)
      .set("Cookie", brokerCookie)
      .send({ value: null })
      .expect(200);

    const rename = (locationName: string) => ({
      city: "Skopje",
      country: "MK",
      id: origin.id,
      locationName,
      street: "1 Main",
      timeZone: "Europe/Skopje",
      type: "pickup",
    });

    const keepDestination = {
      city: "Ohrid",
      country: "MK",
      id: destination.id,
      locationName: "Destination",
      street: "2 Main",
      timeZone: "Europe/Skopje",
      type: "dropoff",
    };

    await request(app.getHttpServer())
      .put(`/api/v1/deliveries/${delivery.id}/stops`)
      .set("Cookie", brokerCookie)
      .send({
        stops: [rename("Renamed origin"), keepDestination],
      })
      .expect(200);

    await request(app.getHttpServer())
      .put(`/api/v1/deliveries/${delivery.id}/stops`)
      .set("Cookie", brokerCookie)
      .send({ stops: [keepDestination] })
      .expect(200);

    const rows = await activityRows(delivery.id);
    expect(rows).toHaveLength(3);

    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          occurredAt: expect.any(Date),
          details: {
            kind: "milestone",
            milestone: "arrival",
            newValue: new Date(firstValue).toISOString(),
            oldValue: null,
            stopId: origin.id,
            stopLabel: "Origin",
            source: "broker",
          },
        }),
        expect.objectContaining({
          details: {
            kind: "milestone",
            milestone: "arrival",
            newValue: new Date(correctedValue).toISOString(),
            oldValue: new Date(firstValue).toISOString(),
            stopId: origin.id,
            stopLabel: "Origin",
            source: "broker",
          },
        }),
        expect.objectContaining({
          details: {
            kind: "milestone",
            milestone: "arrival",
            newValue: null,
            oldValue: new Date(correctedValue).toISOString(),
            stopId: origin.id,
            stopLabel: "Origin",
            source: "broker",
          },
        }),
      ])
    );

    const [archived] = await db
      .select({ archivedAt: deliveryStops.archivedAt })
      .from(deliveryStops)
      .where(eq(deliveryStops.id, origin.id));

    expect(archived?.archivedAt).toBeInstanceOf(Date);
  });
});

function activityRows(deliveryId: string) {
  return db
    .select()
    .from(deliveryActivityEvents)
    .where(eq(deliveryActivityEvents.deliveryId, deliveryId));
}
