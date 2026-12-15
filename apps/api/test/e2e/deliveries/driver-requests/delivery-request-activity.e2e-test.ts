import { sendDriverRequestMail } from "@roadvant/email";
import { eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";
import { z } from "zod";

import {
  deliveryActivityEvents,
  deliveryStops,
  deliveries,
  driverRequests,
  requestEmailDispatches,
} from "@/core/database/schemas";
import { ActivityWriterRepository } from "@/deliveries/activity/activity-writer.repository";

import { drainOutbox } from "../../../helpers/outbox";
import { db } from "../../../helpers/test-database";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendDriverRequestMail: vi.fn<typeof sendDriverRequestMail>(),
}));

describe("delivery request activity writes (e2e)", () => {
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

  it("records request sends, acceptance, and decline", async () => {
    const { app, createDelivery, send, verifiedDriver } = harness;
    const acceptedEmail = "activity-accepted@roadvant.test";
    const acceptedDriver = await verifiedDriver(acceptedEmail);
    const acceptedDelivery = await createDelivery("ACTIVITY-ACCEPTED");
    const acceptedSend = await send(acceptedDelivery.id, acceptedEmail);
    const acceptedRequestId = z.string().parse(acceptedSend.body.request.id);
    expect(acceptedSend.body).not.toHaveProperty("version");

    const sentDispatch = await vi.waitFor(async () => {
      // The send is queued by the outbox relay, which the suites drive.
      await drainOutbox(harness.app);

      const [dispatch] = await db
        .select()
        .from(requestEmailDispatches)
        .where(eq(requestEmailDispatches.requestId, acceptedRequestId));

      expect(dispatch?.status).toBe("sent");

      return dispatch;
    });

    if (!sentDispatch) {
      throw new Error("Expected the email dispatch to finish sending");
    }

    expect(await activityRows(acceptedDelivery.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: `request:${acceptedRequestId}:sent`,
          details: expect.objectContaining({
            action: "sent",
            email: acceptedEmail,
            kind: "driver_request",
            requestId: acceptedRequestId,
          }),
        }),
        expect.objectContaining({
          id: `dispatch:${sentDispatch.id}:queued`,
          details: {
            kind: "email_dispatch",
            requestId: acceptedRequestId,
            status: "queued",
            failureSummary: null,
          },
        }),
        expect.objectContaining({
          id: `dispatch:${sentDispatch.id}:sent`,
          details: {
            kind: "email_dispatch",
            requestId: acceptedRequestId,
            status: "sent",
            failureSummary: null,
          },
        }),
      ])
    );

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${acceptedRequestId}/accept`)
      .set("Cookie", acceptedDriver)
      .expect(200);

    expect(await activityRows(acceptedDelivery.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: `request:${acceptedRequestId}:accepted`,
          details: expect.objectContaining({
            action: "accepted",
            email: acceptedEmail,
            kind: "driver_request",
            requestId: acceptedRequestId,
          }),
        }),
      ])
    );

    const declinedEmail = "activity-declined@roadvant.test";
    const declinedDriver = await verifiedDriver(declinedEmail);
    const declinedDelivery = await createDelivery("ACTIVITY-DECLINED");
    const declinedSend = await send(declinedDelivery.id, declinedEmail);
    const declinedRequestId = z.string().parse(declinedSend.body.request.id);

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${declinedRequestId}/decline`)
      .set("Cookie", declinedDriver)
      .expect(200);

    expect(await activityRows(declinedDelivery.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: `request:${declinedRequestId}:declined`,
          details: expect.objectContaining({
            action: "declined",
            email: declinedEmail,
            kind: "driver_request",
            requestId: declinedRequestId,
          }),
        }),
      ])
    );
  });

  it("records explicit revocation and both sides of reassignment", async () => {
    const { app, brokerCookie, createDelivery, send } = harness;
    const revokedDelivery = await createDelivery("ACTIVITY-REVOKED");

    const revokedSend = await send(
      revokedDelivery.id,
      "activity-revoked@roadvant.test"
    );

    const revokedRequestId = z.string().parse(revokedSend.body.request.id);

    await request(app.getHttpServer())
      .post(
        `/api/v1/deliveries/${revokedDelivery.id}/requests/${revokedRequestId}/revoke`
      )
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(await activityRows(revokedDelivery.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: `request:${revokedRequestId}:revoked`,
          details: expect.objectContaining({
            action: "revoked",
            email: "activity-revoked@roadvant.test",
          }),
        }),
      ])
    );

    const reassignedDelivery = await createDelivery("ACTIVITY-REASSIGNED");

    const first = await send(
      reassignedDelivery.id,
      "activity-old@roadvant.test"
    );

    const oldRequestId = z.string().parse(first.body.request.id);

    const next = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${reassignedDelivery.id}/requests`)
      .set("Cookie", brokerCookie)
      .send({ email: "activity-new@roadvant.test" })
      .expect(201);

    const newRequestId = z.string().parse(next.body.request.id);

    expect(await activityRows(reassignedDelivery.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: `request:${oldRequestId}:revoked`,
          details: expect.objectContaining({
            action: "revoked",
            email: "activity-old@roadvant.test",
          }),
        }),
        expect.objectContaining({
          id: `request:${newRequestId}:sent`,
          details: expect.objectContaining({
            action: "sent",
            email: "activity-new@roadvant.test",
          }),
        }),
      ])
    );
  });

  it("records revocation when cancelling or completing a delivery", async () => {
    const { app, brokerCookie, createDelivery, send } = harness;
    const cancelled = await createDelivery("ACTIVITY-CANCELLED");

    const cancelledSend = await send(
      cancelled.id,
      "activity-cancelled@roadvant.test"
    );

    const cancelledRequestId = z.string().parse(cancelledSend.body.request.id);

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${cancelled.id}/cancel`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(await activityRows(cancelled.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: `request:${cancelledRequestId}:revoked`,
          details: expect.objectContaining({ action: "revoked" }),
        }),
      ])
    );

    const completed = await createDelivery("ACTIVITY-COMPLETED");

    await db
      .update(deliveries)
      .set({ status: "awaiting_driver" })
      .where(eq(deliveries.id, completed.id));

    await db
      .update(deliveryStops)
      .set({ departedAt: new Date("2026-09-23T12:00:00.000Z") })
      .where(eq(deliveryStops.deliveryId, completed.id));

    const completedSend = await send(
      completed.id,
      "activity-completed@roadvant.test"
    );

    const completedRequestId = z.string().parse(completedSend.body.request.id);

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${completed.id}/complete`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(await activityRows(completed.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: `request:${completedRequestId}:revoked`,
          details: expect.objectContaining({ action: "revoked" }),
        }),
      ])
    );
  });

  it("leaves no duplicate request or event after an active-email conflict", async () => {
    const { app, brokerCookie, createDelivery } = harness;
    const duplicateDelivery = await createDelivery("ACTIVITY-DUPLICATE");

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${duplicateDelivery.id}/requests`)
      .set("Cookie", brokerCookie)
      .send({ email: "activity-duplicate@roadvant.test" })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${duplicateDelivery.id}/requests`)
      .set("Cookie", brokerCookie)
      .send({ email: "activity-duplicate@roadvant.test" })
      .expect(409);

    expect(await requestsFor(duplicateDelivery.id)).toHaveLength(1);
    const duplicateActivities = await activityRows(duplicateDelivery.id);

    expect(
      duplicateActivities.filter(
        (event) => event.id.startsWith("request:") && event.id.endsWith(":sent")
      )
    ).toHaveLength(1);

    const failedDelivery = await createDelivery("ACTIVITY-ROLLBACK");

    const append = vi
      .spyOn(app.get(ActivityWriterRepository), "append")
      .mockRejectedValueOnce(new Error("forced activity insert failure"));

    try {
      await request(app.getHttpServer())
        .post(`/api/v1/deliveries/${failedDelivery.id}/requests`)
        .set("Cookie", brokerCookie)
        .send({ email: "activity-rollback@roadvant.test" })
        .expect(500);
    } finally {
      append.mockRestore();
    }

    expect(await requestsFor(failedDelivery.id)).toHaveLength(0);
    expect(await activityRows(failedDelivery.id)).toHaveLength(0);
  });
});

function activityRows(deliveryId: string) {
  return db
    .select()
    .from(deliveryActivityEvents)
    .where(eq(deliveryActivityEvents.deliveryId, deliveryId));
}

function requestsFor(deliveryId: string) {
  return db
    .select()
    .from(driverRequests)
    .where(eq(driverRequests.deliveryId, deliveryId));
}
