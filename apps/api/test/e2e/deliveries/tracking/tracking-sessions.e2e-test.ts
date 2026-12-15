import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import request from "supertest";

import {
  deliveryTrackingSessions,
  driverRequests,
} from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createTrackingAssignment } from "../../../integration/deliveries/tracking/tracking.fixtures";
import { createTrackingHarness } from "./tracking-harness";

describe("driver tracking sessions (e2e)", () => {
  let h: Awaited<ReturnType<typeof createTrackingHarness>>;

  beforeEach(async () => {
    h = await createTrackingHarness(h?.app);
  });

  afterAll(async () => {
    await h.app.close();
  });

  it("requires authentication", async () => {
    await request(h.app.getHttpServer())
      .get("/api/v1/driver/tracking/current")
      .expect(401);
  });

  it("hides foreign assignments and sessions, including recovery and upload", async () => {
    await h.start(h.startBody(), h.foreign.cookie).expect(404).expect({
      statusCode: 404,
      error: "Not Found",
      message: "Not Found",
    });

    await Promise.all(
      [h.assignment.id, randomUUID()].flatMap((id) => [
        h.get(`sessions/${id}`, h.foreign.cookie).expect(404),
        h
          .post(
            `${id}/stop`,
            {
              commandId: randomUUID(),
              installationId: randomUUID(),
              reason: "device_recovery",
            },
            h.foreign.cookie
          )
          .expect(404),
        h
          .post(
            `${id}/points`,
            { installationId: randomUUID(), points: [] },
            h.foreign.cookie
          )
          .expect(404),
      ])
    );
  });

  it("starts without broker membership, replays lost responses, and serializes devices across organizations", async () => {
    const body = h.startBody();
    const first = await h.start(body).expect(201);

    expect(first.body).toMatchObject({
      id: body.sessionId,
      requestId: h.assignment.requestId,
      installationId: body.installationId,
      clientStartedAt: body.clientStartedAt,
      endedAt: null,
    });

    expect(first.body).not.toHaveProperty("organizationId");
    expect(first.body).not.toHaveProperty("driverId");

    expect(
      await h
        .start(body)
        .expect(201)
        .then((r) => r.body)
    ).toEqual(first.body);

    await h.start({ ...body, installationId: randomUUID() }).expect(409);
    await h.get(`sessions/${body.sessionId}`, h.foreign.cookie).expect(404);

    await h
      .post(
        `${body.sessionId}/stop`,
        {
          commandId: randomUUID(),
          installationId: randomUUID(),
          reason: "device_recovery",
        },
        h.foreign.cookie
      )
      .expect(404);

    await h
      .post(
        `${body.sessionId}/points`,
        { installationId: body.installationId, points: [] },
        h.foreign.cookie
      )
      .expect(404);

    const current = await h.get("current").expect(200);
    expect(current.body.session.id).toBe(body.sessionId);

    const [assignment] = await db
      .select()
      .from(driverRequests)
      .where(eq(driverRequests.id, h.assignment.requestId));

    expect(assignment?.startedAt?.toISOString()).toBe(
      first.body.serverStartedAt
    );

    const stop = {
      commandId: randomUUID(),
      installationId: body.installationId,
      clientStoppedAt: body.clientStartedAt,
      reason: "startup_failure",
    };

    await h
      .post(`${body.sessionId}/stop`, { ...stop, installationId: randomUUID() })
      .expect(409);

    const ended = await h.post(`${body.sessionId}/stop`, stop).expect(200);
    expect(ended.body.endReason).toBe("startup_failure");

    expect(
      await h
        .post(`${body.sessionId}/stop`, stop)
        .expect(200)
        .then((r) => r.body)
    ).toEqual(ended.body);

    await h
      .post(`${body.sessionId}/stop`, { ...stop, reason: "driver_stop" })
      .expect(409);

    await db
      .update(driverRequests)
      .set({ state: "revoked", revokedAt: new Date() })
      .where(eq(driverRequests.id, h.assignment.requestId));

    expect(
      await h
        .start(body)
        .expect(201)
        .then((r) => r.body)
    ).toEqual(first.body);

    await h.start().expect(409);

    await db
      .update(driverRequests)
      .set({ state: "accepted", revokedAt: null })
      .where(eq(driverRequests.id, h.assignment.requestId));

    expect(
      await h
        .get(`sessions/${body.sessionId}`)
        .expect(200)
        .then((r) => r.body)
    ).toEqual(ended.body);

    const otherAssignment = await createTrackingAssignment(h.owner.id);
    const contenders = [h.startBody(), h.startBody()];

    const responses = await Promise.all([
      h.start(contenders[0]),
      h.start(contenders[1], h.owner.cookie, otherAssignment.requestId),
    ]);

    expect(responses.map((r) => r.status).toSorted()).toEqual([201, 409]);
    const open = await h.get("current").expect(200);

    const recovered = await h
      .post(`${open.body.session.id}/stop`, {
        commandId: randomUUID(),
        installationId: randomUUID(),
        reason: "device_recovery",
      })
      .expect(200);

    expect(recovered.body.endReason).toBe("device_recovery");

    expect(recovered.body.endedAt >= open.body.session.serverStartedAt).toBe(
      true
    );

    await h.get("current").expect(200).expect({ session: null });
    expect(await db.select().from(deliveryTrackingSessions)).toHaveLength(2);
  });
});
