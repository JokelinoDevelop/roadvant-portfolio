import { sendDriverRequestMail } from "@roadvant/email";
import { eq, inArray } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";
import { z } from "zod";

import {
  deliveryActivityEvents,
  deliveries,
  driverRequests,
  requestEmailDispatches,
} from "@/core/database/schemas";
import { RequestEmailQueue } from "@/deliveries/email/request-email.queue";
import { RequestEmailReconciler } from "@/deliveries/email/request-email.reconciler";

import { drainOutbox } from "../../../helpers/outbox";
import { db } from "../../../helpers/test-database";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendDriverRequestMail: vi.fn<typeof sendDriverRequestMail>(),
}));

describe("driver request email lifecycle (e2e)", () => {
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

  it("persists and sends a request, then reassigns an accepted driver", async () => {
    const { app, createDelivery, verifiedDriver, send } = harness;
    const delivery = await createDelivery("ENABLED-ACCEPT");
    const firstEmail = "enabled-first@roadvant.test";
    const driverCookie = await verifiedDriver(firstEmail);
    const sent = await send(delivery.id, firstEmail);
    const firstRequestId = z.string().parse(sent.body.request.id);

    expect(sent.body).toMatchObject({
      request: { state: "pending" },
    });

    expect(sent.body).not.toHaveProperty("version");

    const [dispatch] = await db
      .select()
      .from(requestEmailDispatches)
      .where(eq(requestEmailDispatches.requestId, firstRequestId));

    expect(dispatch).toBeDefined();

    await vi.waitFor(async () => {
      await drainOutbox(harness.app);

      expect(sendDriverRequestMail).toHaveBeenCalledWith(
        firstEmail,
        expect.objectContaining({
          requestUrl: expect.stringContaining(firstRequestId),
        })
      );
    });

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${firstRequestId}/accept`)
      .set("Cookie", driverCookie)
      .expect(200)
      .expect((response) => {
        expect(response.body.state).toBe("accepted");
        expect(response.body).not.toHaveProperty("version");
      });

    const reassigned = await send(delivery.id, "enabled-second@roadvant.test");
    expect(reassigned.body).not.toHaveProperty("version");

    const [oldRequest] = await db
      .select()
      .from(driverRequests)
      .where(eq(driverRequests.id, firstRequestId));

    expect(oldRequest?.state).toBe("revoked");

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${firstRequestId}/accept`)
      .set("Cookie", driverCookie)
      .expect(409);
  });

  it("declines, retries a failed dispatch, and revokes the replacement", async () => {
    const { app, brokerCookie, createDelivery, verifiedDriver, send } = harness;
    const delivery = await createDelivery("ENABLED-DECLINE");
    const email = "enabled-decline@roadvant.test";
    const driverCookie = await verifiedDriver(email);
    const sent = await send(delivery.id, email);
    const requestId = z.string().parse(sent.body.request.id);

    await vi.waitFor(async () => {
      // The send is queued by the outbox relay, which the suites drive.
      await drainOutbox(harness.app);

      const [dispatch] = await db
        .select()
        .from(requestEmailDispatches)
        .where(eq(requestEmailDispatches.requestId, requestId));

      expect(dispatch?.status).toBe("sent");
    });

    await db
      .update(requestEmailDispatches)
      .set({ status: "failed" })
      .where(eq(requestEmailDispatches.requestId, requestId));

    const retried = await request(app.getHttpServer())
      .post(
        `/api/v1/deliveries/${delivery.id}/requests/${requestId}/retry-email`
      )
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(retried.body).toMatchObject({
      request: { emailStatus: "queued" },
    });

    expect(retried.body).not.toHaveProperty("version");

    const dispatches = await db
      .select()
      .from(requestEmailDispatches)
      .where(eq(requestEmailDispatches.requestId, requestId));

    expect(dispatches).toHaveLength(2);

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${requestId}/decline`)
      .set("Cookie", driverCookie)
      .expect(200);

    const replacement = await send(
      delivery.id,
      "enabled-replacement@roadvant.test"
    );

    await request(app.getHttpServer())
      .post(
        `/api/v1/deliveries/${delivery.id}/requests/${replacement.body.request.id}/revoke`
      )
      .set("Cookie", brokerCookie)
      .expect(200);

    const [updated] = await db
      .select()
      .from(deliveries)
      .where(eq(deliveries.id, delivery.id));

    expect(updated?.status).toBe("awaiting_driver");
  });

  it("serializes acceptance against reassignment", async () => {
    const { app, brokerCookie, createDelivery, verifiedDriver, send } = harness;
    const delivery = await createDelivery("ENABLED-RACE");
    const email = "enabled-race@roadvant.test";
    const driverCookie = await verifiedDriver(email);
    const sent = await send(delivery.id, email);
    const oldId = z.string().parse(sent.body.request.id);

    const [accept, reassign] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/driver/requests/${oldId}/accept`)
        .set("Cookie", driverCookie),
      request(app.getHttpServer())
        .post(`/api/v1/deliveries/${delivery.id}/requests`)
        .set("Cookie", brokerCookie)
        .send({ email: "enabled-race-new@roadvant.test" }),
    ]);

    expect(reassign.status).toBe(201);
    expect([200, 409]).toContain(accept.status);

    const active = await db
      .select()
      .from(driverRequests)
      .where(eq(driverRequests.deliveryId, delivery.id));

    expect(
      active.filter(
        (row) => row.state === "pending" || row.state === "accepted"
      )
    ).toHaveLength(1);
  });

  it("serializes concurrent sends to one current pending request", async () => {
    const { app, brokerCookie, createDelivery } = harness;
    const delivery = await createDelivery("ENABLED-SEND-RACE");

    const emails = [
      "enabled-send-race-first@roadvant.test",
      "enabled-send-race-second@roadvant.test",
    ];

    const responses = await Promise.all(
      emails.map((email) =>
        request(app.getHttpServer())
          .post(`/api/v1/deliveries/${delivery.id}/requests`)
          .set("Cookie", brokerCookie)
          .send({ email })
      )
    );

    expect(responses.map((response) => response.status)).toEqual([201, 201]);

    const stored = await db
      .select()
      .from(driverRequests)
      .where(eq(driverRequests.deliveryId, delivery.id));

    expect(stored).toHaveLength(2);
    expect(stored.filter((row) => row.state === "pending")).toHaveLength(1);
    expect(stored.filter((row) => row.state === "revoked")).toHaveLength(1);

    const requestIds = stored.map((row) => row.id);

    const dispatches = await db
      .select()
      .from(requestEmailDispatches)
      .where(inArray(requestEmailDispatches.requestId, requestIds));

    expect(dispatches).toHaveLength(2);

    const events = await db
      .select()
      .from(deliveryActivityEvents)
      .where(eq(deliveryActivityEvents.deliveryId, delivery.id));

    for (const row of stored) {
      expect(
        events.filter((event) => event.id === `request:${row.id}:sent`)
      ).toHaveLength(1);

      const dispatch = dispatches.find((item) => item.requestId === row.id);
      expect(dispatch).toBeDefined();

      expect(
        events.filter((event) => event.id === `dispatch:${dispatch?.id}:queued`)
      ).toHaveLength(1);
    }
  });

  it("allows only one of two incompatible driver decisions", async () => {
    const { app, createDelivery, verifiedDriver, send } = harness;
    const delivery = await createDelivery("ENABLED-DECISION-RACE");
    const email = "enabled-decision-race@roadvant.test";
    const driverCookie = await verifiedDriver(email);
    const sent = await send(delivery.id, email);
    const requestId = z.string().parse(sent.body.request.id);

    const [accepted, declined] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/driver/requests/${requestId}/accept`)
        .set("Cookie", driverCookie),
      request(app.getHttpServer())
        .post(`/api/v1/driver/requests/${requestId}/decline`)
        .set("Cookie", driverCookie),
    ]);

    expect([accepted.status, declined.status].toSorted()).toEqual([200, 409]);

    const [stored] = await db
      .select()
      .from(driverRequests)
      .where(eq(driverRequests.id, requestId));

    expect(["accepted", "declined"]).toContain(stored?.state);

    const events = await db
      .select()
      .from(deliveryActivityEvents)
      .where(eq(deliveryActivityEvents.deliveryId, delivery.id));

    const decisions = events.filter((event) =>
      [
        `request:${requestId}:accepted`,
        `request:${requestId}:declined`,
      ].includes(event.id)
    );

    expect(decisions).toHaveLength(1);
    expect(decisions[0]?.id).toBe(`request:${requestId}:${stored?.state}`);

    const dispatches = await db
      .select()
      .from(requestEmailDispatches)
      .where(eq(requestEmailDispatches.requestId, requestId));

    expect(dispatches).toHaveLength(1);
  });

  it("reconciles a committed dispatch after Redis enqueue fails", async () => {
    const { app, createDelivery, send } = harness;
    const delivery = await createDelivery("ENABLED-RECOVERY");
    const queue = app.get(RequestEmailQueue);

    const enqueue = vi
      .spyOn(queue, "enqueue")
      .mockRejectedValueOnce(new Error("Redis unavailable"));

    const sent = await send(delivery.id, "enabled-recovery@roadvant.test");
    const requestId = z.string().parse(sent.body.request.id);

    const [dispatch] = await db
      .select()
      .from(requestEmailDispatches)
      .where(eq(requestEmailDispatches.requestId, requestId));

    expect(dispatch?.status).toBe("queued");
    enqueue.mockRestore();
    await app.get(RequestEmailReconciler).runOnce();

    await vi.waitFor(async () => {
      // The send is queued by the outbox relay, which the suites drive.
      await drainOutbox(harness.app);

      const [recovered] = await db
        .select()
        .from(requestEmailDispatches)
        .where(eq(requestEmailDispatches.requestId, requestId));

      expect(recovered?.status).toBe("sent");
    });
  });
});
