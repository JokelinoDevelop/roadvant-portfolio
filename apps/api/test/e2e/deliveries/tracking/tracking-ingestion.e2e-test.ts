import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import request from "supertest";

import {
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  driverRequests,
} from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createTrackingHarness } from "./tracking-harness";

describe("driver tracking ingestion (e2e)", () => {
  let h: Awaited<ReturnType<typeof createTrackingHarness>>;

  beforeEach(async () => {
    h = await createTrackingHarness(h?.app);
  });

  afterAll(async () => {
    await h.app.close();
  });

  it("normalizes device time, acknowledges identical retries, and isolates invalid neighbors", async () => {
    const body = h.startBody();
    const started = await h.start(body).expect(201);

    const point = {
      sequence: 0,
      clientCapturedAt: body.clientStartedAt,
      latitude: 90,
      longitude: -180,
      accuracy: null,
    };

    const upload = (points: unknown[], installationId = body.installationId) =>
      h.post(`${body.sessionId}/points`, { installationId, points });

    await upload([point], randomUUID()).expect(409);

    await upload([
      null,
      "bad",
      { ...point, sequence: 10 },
      { ...point, sequence: 11, latitude: {} },
      { ...point, sequence: 12, extra: true },
    ])
      .expect(200)
      .expect({
        acknowledged: [10],
        rejected: [
          { index: 0, sequence: null, code: "invalid_point" },
          { index: 1, sequence: null, code: "invalid_point" },
          { index: 3, sequence: 11, code: "invalid_point" },
          { index: 4, sequence: 12, code: "invalid_point" },
        ],
      });

    const sent = await upload([
      point,
      { ...point, sequence: 1, latitude: 91 },
      { ...point, sequence: 2, accuracy: -1 },
      { ...point, sequence: 3, clientCapturedAt: "invalid" },
      { ...point, sequence: -1 },
    ]).expect(200);

    expect(sent.body).toEqual({
      acknowledged: [0],
      rejected: [
        { index: 1, sequence: 1, code: "invalid_point" },
        { index: 2, sequence: 2, code: "invalid_point" },
        { index: 3, sequence: 3, code: "invalid_point" },
        { index: 4, sequence: null, code: "invalid_point" },
      ],
    });

    await upload([
      point,
      { ...point, latitude: 89 },
      { ...point, sequence: 4, accuracy: 100_000 },
    ])
      .expect(200)
      .expect({
        acknowledged: [0, 4],
        rejected: [{ index: 1, sequence: 0, code: "sequence_conflict" }],
      });

    const rows = await db.select().from(deliveryTrackingPoints);
    expect(rows).toHaveLength(3);

    expect(rows[0]?.capturedAt.toISOString()).toBe(
      started.body.serverStartedAt
    );

    expect(rows[0]?.clientCapturedAt.toISOString()).toBe(body.clientStartedAt);
    await upload(Array.from({ length: 501 }, () => point)).expect(400);
    await upload([{ ...point, extra: "x".repeat(110_000) }]).expect(413);

    const stop = {
      commandId: randomUUID(),
      installationId: body.installationId,
      clientStoppedAt: body.clientStartedAt,
      reason: "driver_stop",
    };

    await h.post(`${body.sessionId}/stop`, stop).expect(200);

    await db
      .update(driverRequests)
      .set({ state: "revoked", revokedAt: new Date() })
      .where(eq(driverRequests.id, h.assignment.requestId));

    await upload([
      point,
      { ...point, sequence: 5 },
      { ...point, sequence: 6, clientCapturedAt: "2026-10-29T12:00:00.001Z" },
    ])
      .expect(200)
      .expect({
        acknowledged: [0, 5],
        rejected: [{ index: 2, sequence: 6, code: "after_cutoff" }],
      });

    await request(h.app.getHttpServer())
      .get(`/api/v1/driver/deliveries/${h.assignment.requestId}`)
      .set("Cookie", h.owner.cookie)
      .expect(404);
  });

  it("rejects deeply nested and overflowing JSON items without blocking valid neighbors", async () => {
    const body = h.startBody();
    await h.start(body).expect(201);

    const point = {
      sequence: 7,
      clientCapturedAt: body.clientStartedAt,
      latitude: 0,
      longitude: 0,
      accuracy: 0,
    };

    const nested = `${"[".repeat(2000)}0${"]".repeat(2000)}`;

    const overflowing = JSON.stringify({ ...point, sequence: 6 }).replace(
      '"accuracy":0',
      '"accuracy":1e400'
    );

    await request(h.app.getHttpServer())
      .post(`/api/v1/driver/tracking/sessions/${body.sessionId}/points`)
      .set("Cookie", h.owner.cookie)
      .set("Content-Type", "application/json")
      .send(
        `{"installationId":"${body.installationId}","points":[${nested},${overflowing},${JSON.stringify(point)}]}`
      )
      .expect(200)
      .expect({
        acknowledged: [7],
        rejected: [
          { index: 0, sequence: null, code: "invalid_point" },
          { index: 1, sequence: 6, code: "invalid_point" },
        ],
      });
  });

  it("rejects numeric and time boundaries without losing valid fixes", async () => {
    const body = h.startBody();
    await h.start(body).expect(201);

    const point = {
      sequence: 0,
      clientCapturedAt: body.clientStartedAt,
      latitude: -90,
      longitude: 180,
      accuracy: 0,
    };

    const invalid = [
      { ...point, sequence: 1.5 },
      { ...point, sequence: 9_007_199_254_740_992 },
      { ...point, sequence: 1, longitude: 180.001 },
      { ...point, sequence: 2, latitude: -90.001 },
      { ...point, sequence: 3, clientCapturedAt: "2026-10-29T11:59:59.999Z" },
      { ...point, sequence: 4, clientCapturedAt: "2100-01-01T00:00:00.000Z" },
      { ...point, sequence: 9_007_199_254_740_991 },
    ];

    const response = await h
      .post(`${body.sessionId}/points`, {
        installationId: body.installationId,
        points: invalid,
      })
      .expect(200);

    expect(response.body).toEqual({
      acknowledged: [9_007_199_254_740_991],
      rejected: [
        { index: 0, sequence: null, code: "invalid_point" },
        { index: 1, sequence: null, code: "invalid_point" },
        { index: 2, sequence: 1, code: "invalid_point" },
        { index: 3, sequence: 2, code: "invalid_point" },
        { index: 4, sequence: 3, code: "before_start" },
        { index: 5, sequence: 4, code: "future_point" },
      ],
    });

    await h
      .post(`${body.sessionId}/stop`, {
        commandId: randomUUID(),
        installationId: body.installationId,
        clientStoppedAt: "2026-10-29T11:59:59.999Z",
        reason: "driver_stop",
      })
      .expect(400);

    const stillOpen = await h.get("current").expect(200);
    expect(stillOpen.body.session.id).toBe(body.sessionId);
  });

  it("uses the earliest server/local cutoff and serializes closure with ingestion", async () => {
    const body = h.startBody();

    await db
      .update(driverRequests)
      .set({ state: "accepted" })
      .where(eq(driverRequests.id, h.assignment.requestId));

    await h.start(body).expect(201);

    const point = {
      sequence: 0,
      clientCapturedAt: body.clientStartedAt,
      latitude: 0,
      longitude: 0,
      accuracy: 0,
    };

    await Promise.all([
      h
        .post(`${body.sessionId}/points`, {
          installationId: body.installationId,
          points: [point],
        })
        .expect(200),
      h
        .post(`${body.sessionId}/stop`, {
          commandId: randomUUID(),
          installationId: randomUUID(),
          reason: "device_recovery",
        })
        .expect(200),
    ]);

    await h
      .post(`${body.sessionId}/stop`, {
        commandId: randomUUID(),
        installationId: body.installationId,
        clientStoppedAt: body.clientStartedAt,
        reason: "driver_stop",
      })
      .expect(200);

    const [stored] = await db
      .select()
      .from(deliveryTrackingSessions)
      .where(eq(deliveryTrackingSessions.id, body.sessionId));

    expect(stored?.clientStoppedAt?.toISOString()).toBe(body.clientStartedAt);

    await h
      .post(`${body.sessionId}/points`, {
        installationId: body.installationId,
        points: [
          {
            ...point,
            sequence: 1,
            clientCapturedAt: "2026-10-29T12:00:00.001Z",
          },
        ],
      })
      .expect(200)
      .expect({
        acknowledged: [],
        rejected: [{ index: 0, sequence: 1, code: "after_cutoff" }],
      });
  });
});
