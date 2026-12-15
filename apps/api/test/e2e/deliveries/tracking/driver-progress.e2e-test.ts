import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";

import { deliveryStops } from "@/core/database/schemas";
import { RemainingDistanceQueue } from "@/deliveries/routing/remaining-distance.queue";

import { drainOutbox } from "../../../helpers/outbox";
import { db } from "../../../helpers/test-database";
import { createDriverProgressHarness } from "./driver-progress-harness";

describe("driver progress (e2e)", () => {
  let h: Awaited<ReturnType<typeof createDriverProgressHarness>>;

  beforeEach(async () => {
    h = await createDriverProgressHarness(h?.app);
  });

  afterAll(async () => {
    await h.app.close();
  });

  it("hides foreign assignments and rejects unstarted progress and backdating", async () => {
    await h
      .command(`stops/${h.stopId}/arrival`, randomUUID(), h.foreign.cookie)
      .expect(404)
      .expect({ statusCode: 404, error: "Not Found", message: "Not Found" });

    await h.command(`stops/${h.stopId}/arrival`).expect(409).expect({
      statusCode: 409,
      error: "Conflict",
      message: "Assignment must be started first",
    });

    await h.command("complete").expect(409);

    await request(h.app.getHttpServer())
      .post(
        `/api/v1/driver/deliveries/${h.assignment.requestId}/stops/${h.stopId}/arrival`
      )
      .set("Cookie", h.owner.cookie)
      .send({ commandId: randomUUID(), value: "2020-01-01T00:00:00Z" })
      .expect(400);
  });

  it("uses server times, enforces arrival, replays commands and allows stopped tracking progress", async () => {
    const body = h.startBody();
    await h.start(body).expect(201);

    await h.command(`stops/${h.stopId}/departure`).expect(409).expect({
      statusCode: 409,
      error: "Conflict",
      message: "Arrival is required before departure",
    });

    await h
      .post(`${body.sessionId}/stop`, {
        commandId: randomUUID(),
        installationId: body.installationId,
        reason: "device_recovery",
      })
      .expect(200);

    const id = randomUUID();
    const before = Date.now();
    const first = await h.command(`stops/${h.stopId}/arrival`, id).expect(200);

    expect(
      await h
        .command(`stops/${h.stopId}/arrival`, id)
        .expect(200)
        .then((response) => response.body)
    ).toEqual(first.body);

    await h.command(`stops/${h.stopId}/departure`, id).expect(409);

    const [stop] = await db
      .select()
      .from(deliveryStops)
      .where(eq(deliveryStops.id, h.stopId));

    expect(stop?.arrivedAt?.getTime()).toBeGreaterThanOrEqual(before);
    expect(stop?.arrivedAt?.getTime()).toBeLessThanOrEqual(Date.now());
    await h.command(`stops/${h.stopId}/arrival`).expect(409);
    await h.command(`stops/${h.stopId}/departure`).expect(200);

    const [departed] = await db
      .select()
      .from(deliveryStops)
      .where(eq(deliveryStops.id, h.stopId));

    expect(departed?.departedAt?.getTime()).toBeGreaterThanOrEqual(before);
    expect(departed?.departedAt?.getTime()).toBeLessThanOrEqual(Date.now());
    await h.command(`stops/${randomUUID()}/arrival`, id).expect(409);
    await h.command(`stops/${randomUUID()}/arrival`).expect(404);
    await h.command("complete").expect(409);
  });

  it("queues a next-stop refresh only once each arrival or departure has committed", async () => {
    await h.start(h.startBody()).expect(201);
    // Earlier writes' messages are not what this test counts.
    await drainOutbox(h.app);

    // What a separate connection sees when the refresh is queued: a job
    // queued before commit would route to the stop the driver just left.
    const committedWhenQueued: { arrived: boolean; departed: boolean }[] = [];

    const schedule = vi
      .spyOn(h.app.get(RemainingDistanceQueue), "enqueueAfterNextStopChange")
      .mockImplementation(async () => {
        const [stop] = await db
          .select()
          .from(deliveryStops)
          .where(eq(deliveryStops.id, h.stopId));

        committedWhenQueued.push({
          arrived: Boolean(stop?.arrivedAt),
          departed: Boolean(stop?.departedAt),
        });
      });

    try {
      // The outbox hands each change to its handler after the commit.
      await h.command(`stops/${h.stopId}/departure`).expect(409);
      await drainOutbox(h.app);
      await h.command(`stops/${h.stopId}/arrival`).expect(200);
      await drainOutbox(h.app);
      await h.command(`stops/${h.stopId}/departure`).expect(200);
      await drainOutbox(h.app);

      expect(schedule.mock.calls).toStrictEqual([
        [h.assignment.deliveryId],
        [h.assignment.deliveryId],
      ]);

      expect(committedWhenQueued).toStrictEqual([
        { arrived: true, departed: false },
        { arrived: true, departed: true },
      ]);
    } finally {
      schedule.mockRestore();
    }
  });

  it("completes only the current plan, retains history ownership and closes tracking", async () => {
    const body = h.startBody();
    await h.start(body).expect(201);

    await db
      .update(deliveryStops)
      .set({ arrivedAt: new Date(), departedAt: new Date() })
      .where(eq(deliveryStops.deliveryId, h.assignment.deliveryId));

    const [added] = await db
      .insert(deliveryStops)
      .values({
        deliveryId: h.assignment.deliveryId,
        position: 2,
        type: "dropoff",
        timeZone: "UTC",
      })
      .returning();

    await h.command("complete").expect(409);
    await h.command(`stops/${added?.id}/arrival`).expect(200);
    await h.command(`stops/${added?.id}/departure`).expect(200);
    const id = randomUUID();
    const first = await h.command("complete", id).expect(200);

    expect(
      await h
        .command("complete", id)
        .expect(200)
        .then((response) => response.body)
    ).toEqual(first.body);

    await h.command("complete").expect(409);
    const response = await h.detail().expect(200);
    expect(response.body.state).toBe("accepted");
    expect(response.body.startedAt).toBeTruthy();
    expect(response.body.delivery.status).toBe("completed");

    expect(response.body.tracking).toMatchObject({
      sessionId: body.sessionId,
      endReason: "completed",
    });

    expect(response.body.tracking.endedAt).toBeTruthy();
    await h.get("current").expect(200).expect({ session: null });

    const history = await request(h.app.getHttpServer())
      .get("/api/v1/driver/deliveries?view=history")
      .set("Cookie", h.owner.cookie)
      .expect(200);

    const completed = history.body.data.find(
      (item: { id: string }) => item.id === h.assignment.requestId
    );

    // The driver app groups history by completion; the list must carry it.
    expect(completed).toMatchObject({
      deliveryStatus: "completed",
      completedAt: expect.any(String),
    });
  });
});
