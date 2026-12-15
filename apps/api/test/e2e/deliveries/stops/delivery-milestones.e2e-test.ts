import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import {
  deliveries,
  deliveryStops,
  stopMilestoneHistory,
} from "@/core/database/schemas";
import { RemainingDistanceQueue } from "@/deliveries/routing/remaining-distance.queue";

import { drainOutbox } from "../../../helpers/outbox";
import { db } from "../../../helpers/test-database";
import { createAdminOrganization } from "../../helpers/admin-organization";
import { createE2eApp } from "../../helpers/app-harness";
import { signUpAsRegularUser } from "../../helpers/auth-helper";
import { createE2eCustomer } from "../../helpers/customer";
import { stubMemberRole } from "../../helpers/member-role-stub";
import { resetE2eState } from "../../helpers/reset-state";

describe("delivery milestones (e2e)", () => {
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

  it("records milestone history and completes only after all stops depart", async () => {
    const delivery = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: `LOAD-MILESTONE-${Date.now()}`,
        stops: [
          {
            type: "pickup",
            locationName: "Origin",
            street: "1 Main",
            city: "Skopje",
            country: "MK",
            timeZone: "Europe/Skopje",
          },
          {
            type: "dropoff",
            locationName: "Destination",
            street: "2 Main",
            city: "Ohrid",
            country: "MK",
            timeZone: "Europe/Skopje",
          },
        ],
      })
      .expect(201);

    await db
      .update(deliveries)
      .set({ status: "awaiting_driver" })
      .where(eq(deliveries.id, delivery.body.id));

    const [pickup, dropoff] = delivery.body.stops;
    const firstArrival = "2026-09-23T10:00:00.000Z";
    const secondArrival = "2026-09-23T12:00:00.000Z";
    const firstDeparture = "2026-09-23T11:00:00.000Z";
    const secondDeparture = "2026-09-23T13:00:00.000Z";

    const baseline = new Date("2000-01-01T00:00:00.000Z");

    await db
      .update(deliveries)
      .set({ updatedAt: baseline })
      .where(eq(deliveries.id, delivery.body.id));

    const arrival = await request(app.getHttpServer())
      .put(
        `/api/v1/deliveries/${delivery.body.id}/stops/${pickup.id}/milestones/arrival`
      )
      .set("Cookie", brokerCookie)
      .send({ value: firstArrival })
      .expect(200);

    expect(new Date(arrival.body.updatedAt).getTime()).toBeGreaterThan(
      baseline.getTime()
    );

    const historyBeforeRepeat = await db
      .select()
      .from(stopMilestoneHistory)
      .where(eq(stopMilestoneHistory.stopId, pickup.id));

    const denyRepeatPermission = stubMemberRole(
      app,
      delivery.body.organizationId,
      {
        role: "accounting",
      }
    );

    let repeatedArrival;

    try {
      repeatedArrival = await request(app.getHttpServer())
        .put(
          `/api/v1/deliveries/${delivery.body.id}/stops/${pickup.id}/milestones/arrival`
        )
        .set("Cookie", brokerCookie)
        .send({ value: firstArrival })
        .expect(200);

      expect(repeatedArrival.body.updatedAt).toBe(arrival.body.updatedAt);
      expect(repeatedArrival.body.allowedActions).toStrictEqual([]);
      expect(repeatedArrival.body).not.toHaveProperty("eligibleActions");
      expect(denyRepeatPermission.mock.calls.length).toBe(1);

      const historyAfterRepeat = await db
        .select()
        .from(stopMilestoneHistory)
        .where(eq(stopMilestoneHistory.stopId, pickup.id));

      expect(historyAfterRepeat).toHaveLength(historyBeforeRepeat.length);
    } finally {
      denyRepeatPermission.mockRestore();
    }

    await request(app.getHttpServer())
      .put(
        `/api/v1/deliveries/${delivery.body.id}/stops/${pickup.id}/milestones/departure`
      )
      .set("Cookie", brokerCookie)
      .send({ value: "2026-09-23T09:00:00.000Z" })
      .expect(409);

    await request(app.getHttpServer())
      .put(
        `/api/v1/deliveries/${delivery.body.id}/stops/${pickup.id}/milestones/departure`
      )
      .set("Cookie", brokerCookie)
      .send({ value: firstDeparture })
      .expect(200);

    const incomplete = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${delivery.body.id}`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(incomplete.body.allowedActions).not.toContain("complete");

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${delivery.body.id}/complete`)
      .set("Cookie", brokerCookie)
      .expect(409);

    await request(app.getHttpServer())
      .put(
        `/api/v1/deliveries/${delivery.body.id}/stops/${dropoff.id}/milestones/arrival`
      )
      .set("Cookie", brokerCookie)
      .send({ value: secondArrival })
      .expect(200);

    await request(app.getHttpServer())
      .put(
        `/api/v1/deliveries/${delivery.body.id}/stops/${dropoff.id}/milestones/departure`
      )
      .set("Cookie", brokerCookie)
      .send({ value: secondDeparture })
      .expect(200);

    const ready = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${delivery.body.id}`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(ready.body.allowedActions).toContain("complete");

    const completed = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${delivery.body.id}/complete`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(completed.body.status).toBe("completed");
    expect(completed.body.allowedActions).not.toContain("record_stop_progress");
    expect(completed.body).not.toHaveProperty("version");

    await request(app.getHttpServer())
      .put(
        `/api/v1/deliveries/${delivery.body.id}/stops/${pickup.id}/milestones/arrival`
      )
      .set("Cookie", brokerCookie)
      .send({ value: "2026-09-23T10:30:00.000Z" })
      .expect(409);

    const history = await db.select().from(stopMilestoneHistory);
    expect(history.filter((row) => row.stopId === pickup.id)).toHaveLength(2);

    const activity = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${delivery.body.id}/activity?pageSize=2`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(activity.body.meta).toMatchObject({ total: 4, pageCount: 2 });

    expect(
      activity.body.data.every(
        (event: { kind: string }) => event.kind === "milestone"
      )
    ).toBe(true);
  });

  it("advertises progress only where milestone writes are allowed", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: `LOAD-MILESTONE-ELIGIBILITY-${Date.now()}`,
        stops: [{ type: "pickup", locationName: "Origin", timeZone: "UTC" }],
      })
      .expect(201);

    const [stop] = created.body.stops;

    const draft = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(draft.body.allowedActions).not.toContain("record_stop_progress");

    await request(app.getHttpServer())
      .put(
        `/api/v1/deliveries/${created.body.id}/stops/${stop.id}/milestones/arrival`
      )
      .set("Cookie", brokerCookie)
      .send({ value: "2026-09-23T10:00:00.000Z" })
      .expect(409);

    const draftStop = await db
      .select()
      .from(deliveryStops)
      .where(eq(deliveryStops.id, stop.id));

    const draftHistory = await db
      .select()
      .from(stopMilestoneHistory)
      .where(eq(stopMilestoneHistory.stopId, stop.id));

    expect(draftStop[0]).toMatchObject({ arrivedAt: null, departedAt: null });
    expect(draftHistory).toHaveLength(0);

    await db
      .update(deliveries)
      .set({ status: "awaiting_driver" })
      .where(eq(deliveries.id, created.body.id));

    const awaiting = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(awaiting.body.allowedActions).toContain("record_stop_progress");

    const recorded = await request(app.getHttpServer())
      .put(
        `/api/v1/deliveries/${created.body.id}/stops/${stop.id}/milestones/arrival`
      )
      .set("Cookie", brokerCookie)
      .send({ value: "2026-09-23T10:00:00.000Z" })
      .expect(200);

    expect(recorded.body.stops[0].arrivedAt).toBe("2026-09-23T10:00:00.000Z");

    await db
      .update(deliveries)
      .set({ status: "active" })
      .where(eq(deliveries.id, created.body.id));

    const active = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(active.body.allowedActions).toContain("record_stop_progress");
  });

  it("rejects stale and unauthorized milestone writes without changing history", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: `LOAD-MILESTONE-CANCEL-${Date.now()}`,
        stops: [{ type: "pickup", locationName: "Origin", timeZone: "UTC" }],
      })
      .expect(201);

    const [stop] = created.body.stops;

    await db
      .update(deliveries)
      .set({ status: "awaiting_driver" })
      .where(eq(deliveries.id, created.body.id));

    const beforeCancel = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(beforeCancel.body.allowedActions).toContain("record_stop_progress");

    const cancelled = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${created.body.id}/cancel`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(cancelled.body.allowedActions).not.toContain("record_stop_progress");

    await request(app.getHttpServer())
      .put(
        `/api/v1/deliveries/${created.body.id}/stops/${stop.id}/milestones/arrival`
      )
      .set("Cookie", brokerCookie)
      .send({ value: "2026-09-23T10:00:00.000Z" })
      .expect(409);

    const unauthorizedCreated = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: `LOAD-MILESTONE-FORBIDDEN-${Date.now()}`,
        stops: [{ type: "pickup", locationName: "Origin", timeZone: "UTC" }],
      })
      .expect(201);

    const [unauthorizedStop] = unauthorizedCreated.body.stops;

    await db
      .update(deliveries)
      .set({ status: "awaiting_driver" })
      .where(eq(deliveries.id, unauthorizedCreated.body.id));

    const outsiderCookie = await signUpAsRegularUser(
      app,
      `milestone-outsider-${Date.now()}@roadvant.test`
    );

    await request(app.getHttpServer())
      .put(
        `/api/v1/deliveries/${unauthorizedCreated.body.id}/stops/${unauthorizedStop.id}/milestones/arrival`
      )
      .set("Cookie", outsiderCookie)
      .send({ value: "2026-09-23T10:00:00.000Z" })
      .expect(403);

    const untouchedStops = await Promise.all(
      [stop.id, unauthorizedStop.id].map(async (stopId) => {
        const [currentStop, history] = await Promise.all([
          db.select().from(deliveryStops).where(eq(deliveryStops.id, stopId)),
          db
            .select()
            .from(stopMilestoneHistory)
            .where(eq(stopMilestoneHistory.stopId, stopId)),
        ]);

        return { currentStop: currentStop[0], history };
      })
    );

    for (const { currentStop, history } of untouchedStops) {
      expect(currentStop).toMatchObject({
        arrivedAt: null,
        departedAt: null,
      });

      expect(history).toHaveLength(0);
    }
  });

  it("rejects an invalid milestone before the response permission lookup", async () => {
    const delivery = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: `LOAD-INVALID-MILESTONE-${Date.now()}`,
        stops: [{ type: "pickup", locationName: "Origin", timeZone: "UTC" }],
      })
      .expect(201);

    const [stop] = delivery.body.stops;

    const lookup = stubMemberRole(
      app,
      delivery.body.organizationId,
      new Error("authorization service unavailable")
    );

    try {
      const response = await request(app.getHttpServer())
        .put(
          `/api/v1/deliveries/${delivery.body.id}/stops/${stop.id}/milestones/unknown`
        )
        .set("Cookie", brokerCookie)
        .send({ value: null })
        .expect(400);

      expect(response.body.issues).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: "type" })])
      );

      expect(lookup.mock.calls.length).toBe(0);

      const [persistedStop] = await db
        .select()
        .from(deliveryStops)
        .where(eq(deliveryStops.id, stop.id));

      expect(persistedStop).toMatchObject({
        arrivedAt: null,
        departedAt: null,
      });

      const history = await db
        .select()
        .from(stopMilestoneHistory)
        .where(eq(stopMilestoneHistory.stopId, stop.id));

      expect(history).toHaveLength(0);
    } finally {
      lookup.mockRestore();
    }
  });

  it("queues a next-stop refresh once a milestone or stop edit has committed", async () => {
    const delivery = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: `LOAD-REFRESH-${Date.now()}`,
        stops: [
          {
            type: "pickup",
            locationName: "Origin",
            street: "1 Main",
            city: "Skopje",
            country: "MK",
            timeZone: "Europe/Skopje",
          },
        ],
      })
      .expect(201);

    await db
      .update(deliveries)
      .set({ status: "awaiting_driver" })
      .where(eq(deliveries.id, delivery.body.id));

    const [pickup] = delivery.body.stops;
    // The create's own messages are not what this test counts.
    await drainOutbox(app);

    // What a separate connection sees when the refresh is queued.
    const committedWhenQueued: { arrived: boolean; street: string | null }[] =
      [];

    const schedule = vi
      .spyOn(app.get(RemainingDistanceQueue), "enqueueAfterNextStopChange")
      .mockImplementation(async () => {
        const [stop] = await db
          .select()
          .from(deliveryStops)
          .where(eq(deliveryStops.id, pickup.id));

        committedWhenQueued.push({
          arrived: Boolean(stop?.arrivedAt),
          street: stop?.street ?? null,
        });
      });

    try {
      await request(app.getHttpServer())
        .put(
          `/api/v1/deliveries/${delivery.body.id}/stops/${pickup.id}/milestones/arrival`
        )
        .set("Cookie", brokerCookie)
        .send({ value: "2026-09-23T10:00:00.000Z" })
        .expect(200);

      // The outbox hands each change to its handler after the commit.
      await drainOutbox(app);

      await request(app.getHttpServer())
        .patch(`/api/v1/deliveries/${delivery.body.id}/stops/${pickup.id}`)
        .set("Cookie", brokerCookie)
        .send({ street: "9 Elsewhere" })
        .expect(200);

      await drainOutbox(app);

      expect(schedule.mock.calls).toStrictEqual([
        [delivery.body.id],
        [delivery.body.id],
      ]);

      expect(committedWhenQueued).toStrictEqual([
        { arrived: true, street: "1 Main" },
        { arrived: true, street: "9 Elsewhere" },
      ]);
    } finally {
      schedule.mockRestore();
    }
  });
});
