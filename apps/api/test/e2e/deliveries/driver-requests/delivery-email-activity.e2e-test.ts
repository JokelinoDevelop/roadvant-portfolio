import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import {
  deliveryActivityEvents,
  deliveryStops,
  deliveries,
  driverRequests,
  requestEmailDispatches,
} from "@/core/database/schemas";
import { BrokerDriverRequestsService } from "@/deliveries/driver-requests/broker-driver-requests.service";
import { RequestEmailOutcomeService } from "@/deliveries/email/request-email-outcome.service";
import { RequestEmailDispatchRepository } from "@/deliveries/email/request-email.repository";

import { db } from "../../../helpers/test-database";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

describe("delivery email activity writes (e2e)", () => {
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

  it("records terminal dispatch outcomes once and retries with a new dispatch", async () => {
    const { app, createDelivery } = harness;
    const delivery = await createDelivery("ACTIVITY-OUTCOME-FAILED");

    const { requestResult, dispatchId } = await sendWithoutEnqueue(
      app,
      delivery.id,
      "activity-outcome-failed@roadvant.test"
    );

    const dispatchRepository = app.get(RequestEmailDispatchRepository);
    const outcomeService = app.get(RequestEmailOutcomeService);
    const failedClaim = await dispatchRepository.claim(dispatchId, 60_000);

    if (failedClaim === null) {
      throw new Error("Failed dispatch could not be claimed");
    }

    expect(failedClaim).toBe(1);

    await outcomeService.markFailed(
      dispatchId,
      "Error: email delivery failed",
      failedClaim
    );

    await outcomeService.markFailed(
      dispatchId,
      "Error: duplicate call",
      failedClaim
    );

    let rows = await activityRows(delivery.id);

    expect(
      rows.filter((row) => row.id === `dispatch:${dispatchId}:failed`)
    ).toHaveLength(1);

    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: `dispatch:${dispatchId}:failed`,
          details: expect.objectContaining({
            kind: "email_dispatch",
            requestId: requestResult.response.request?.id,
            status: "failed",
            failureSummary: "Error: email delivery failed",
          }),
        }),
      ])
    );

    const retry = await app
      .get(BrokerDriverRequestsService)
      .retryEmailTransaction(
        requestResult.delivery.organizationId,
        delivery.id,
        requestResult.response.request?.id ?? ""
      );

    expect(retry.dispatchId).not.toBe(dispatchId);
    rows = await activityRows(delivery.id);

    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: `dispatch:${retry.dispatchId}:queued`,
          details: expect.objectContaining({
            kind: "email_dispatch",
            requestId: requestResult.response.request?.id,
            status: "queued",
            failureSummary: null,
          }),
        }),
      ])
    );

    const sentDelivery = await createDelivery("ACTIVITY-OUTCOME-SENT");

    const sent = await sendWithoutEnqueue(
      app,
      sentDelivery.id,
      "activity-outcome-sent@roadvant.test"
    );

    const sentClaim = await dispatchRepository.claim(sent.dispatchId, 60_000);

    if (sentClaim === null) {
      throw new Error("Sent dispatch could not be claimed");
    }

    expect(sentClaim).toBe(1);
    await outcomeService.markSent(sent.dispatchId, sentClaim);
    await outcomeService.markSent(sent.dispatchId, sentClaim);
    const sentRows = await activityRows(sentDelivery.id);

    expect(
      sentRows.filter((row) => row.id === `dispatch:${sent.dispatchId}:sent`)
    ).toHaveLength(1);

    await app
      .get(BrokerDriverRequestsService)
      .revoke(
        requestResult.delivery.organizationId,
        delivery.id,
        requestResult.response.request?.id ?? "",
        requestResult.delivery.createdBy
      );

    rows = await activityRows(delivery.id);

    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: `dispatch:${dispatchId}:failed` }),
        expect.objectContaining({
          id: `dispatch:${retry.dispatchId}:suppressed`,
          details: expect.objectContaining({ status: "suppressed" }),
        }),
      ])
    );

    expect(rows).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: `dispatch:${dispatchId}:suppressed` }),
      ])
    );

    const unrelatedDelivery = await createDelivery("ACTIVITY-OUTCOME-OTHER");
    expect(await activityRows(unrelatedDelivery.id)).toHaveLength(0);
  });

  it("records suppression for queued dispatches revoked, reassigned, declined, cancelled, or completed", async () => {
    const { app, brokerCookie, createDelivery, verifiedDriver } = harness;

    const revokedDelivery = await createDelivery("ACTIVITY-SUPPRESS-REVOKE");

    const revoked = await sendWithoutEnqueue(
      app,
      revokedDelivery.id,
      "activity-suppress-revoke@roadvant.test"
    );

    const revokedRequestId = revoked.requestResult.response.request?.id ?? "";

    await request(app.getHttpServer())
      .post(
        `/api/v1/deliveries/${revokedDelivery.id}/requests/${revokedRequestId}/revoke`
      )
      .set("Cookie", brokerCookie)
      .expect(200);

    await expectDispatchEvent(
      revokedDelivery.id,
      revoked.dispatchId,
      revokedRequestId,
      "suppressed"
    );

    await expectRequestRevocation(
      revokedDelivery.id,
      revoked.dispatchId,
      revokedRequestId
    );

    const reassignedDelivery = await createDelivery(
      "ACTIVITY-SUPPRESS-REASSIGN"
    );

    const first = await sendWithoutEnqueue(
      app,
      reassignedDelivery.id,
      "activity-suppress-old@roadvant.test"
    );

    const oldRequestId = first.requestResult.response.request?.id ?? "";

    const reassigned = await app
      .get(BrokerDriverRequestsService)
      .sendTransaction(
        first.requestResult.delivery.organizationId,
        reassignedDelivery.id,
        first.requestResult.delivery.createdBy,
        { email: "activity-suppress-new@roadvant.test" }
      );

    await expectDispatchEvent(
      reassignedDelivery.id,
      first.dispatchId,
      oldRequestId,
      "suppressed"
    );

    await expectRequestRevocation(
      reassignedDelivery.id,
      first.dispatchId,
      oldRequestId
    );

    expect(reassigned.dispatchId).not.toBe(first.dispatchId);

    const declinedEmail = "activity-suppress-decline@roadvant.test";
    const declinedDriver = await verifiedDriver(declinedEmail);
    const declinedDelivery = await createDelivery("ACTIVITY-SUPPRESS-DECLINE");

    const declined = await sendWithoutEnqueue(
      app,
      declinedDelivery.id,
      declinedEmail
    );

    const declinedRequestId = declined.requestResult.response.request?.id ?? "";

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${declinedRequestId}/decline`)
      .set("Cookie", declinedDriver)
      .expect(200);

    await expectDispatchEvent(
      declinedDelivery.id,
      declined.dispatchId,
      declinedRequestId,
      "suppressed"
    );

    const cancelledDelivery = await createDelivery("ACTIVITY-SUPPRESS-CANCEL");

    const cancelled = await sendWithoutEnqueue(
      app,
      cancelledDelivery.id,
      "activity-suppress-cancel@roadvant.test"
    );

    const cancelledRequestId =
      cancelled.requestResult.response.request?.id ?? "";

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${cancelledDelivery.id}/cancel`)
      .set("Cookie", brokerCookie)
      .expect(200);

    await expectDispatchEvent(
      cancelledDelivery.id,
      cancelled.dispatchId,
      cancelledRequestId,
      "suppressed"
    );

    await expectRequestRevocation(
      cancelledDelivery.id,
      cancelled.dispatchId,
      cancelledRequestId
    );

    const completedDelivery = await createDelivery(
      "ACTIVITY-SUPPRESS-COMPLETE"
    );

    const completed = await sendWithoutEnqueue(
      app,
      completedDelivery.id,
      "activity-suppress-complete@roadvant.test"
    );

    const completedRequestId =
      completed.requestResult.response.request?.id ?? "";

    await db
      .update(deliveryStops)
      .set({ departedAt: new Date("2026-09-23T12:00:00.000Z") })
      .where(eq(deliveryStops.deliveryId, completedDelivery.id));

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${completedDelivery.id}/complete`)
      .set("Cookie", brokerCookie)
      .expect(200);

    await expectDispatchEvent(
      completedDelivery.id,
      completed.dispatchId,
      completedRequestId,
      "suppressed"
    );

    await expectRequestRevocation(
      completedDelivery.id,
      completed.dispatchId,
      completedRequestId
    );
  });

  it("keeps accepted requests on the existing completion and cancellation paths", async () => {
    const { app, brokerCookie, createDelivery, verifiedDriver } = harness;
    const cancelled = await createDelivery("ACTIVITY-ACCEPTED-CANCEL");

    const cancelledRequest = await sendWithoutEnqueue(
      app,
      cancelled.id,
      "activity-accepted-cancel@roadvant.test"
    );

    const cancelledRequestId =
      cancelledRequest.requestResult.response.request?.id ?? "";

    const cancelledDriver = await verifiedDriver(
      "activity-accepted-cancel@roadvant.test"
    );

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${cancelledRequestId}/accept`)
      .set("Cookie", cancelledDriver)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${cancelled.id}/cancel`)
      .set("Cookie", brokerCookie)
      .expect(200);

    await expectRequestRevocation(
      cancelled.id,
      cancelledRequest.dispatchId,
      cancelledRequestId
    );

    const completed = await createDelivery("ACTIVITY-ACCEPTED-COMPLETE");

    const completedRequest = await sendWithoutEnqueue(
      app,
      completed.id,
      "activity-accepted-complete@roadvant.test"
    );

    const completedRequestId =
      completedRequest.requestResult.response.request?.id ?? "";

    const completedDriver = await verifiedDriver(
      "activity-accepted-complete@roadvant.test"
    );

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${completedRequestId}/accept`)
      .set("Cookie", completedDriver)
      .expect(200);

    await db
      .update(deliveryStops)
      .set({ departedAt: new Date("2026-09-23T12:00:00.000Z") })
      .where(eq(deliveryStops.deliveryId, completed.id));

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${completed.id}/complete`)
      .set("Cookie", brokerCookie)
      .expect(200);

    const [acceptedRequest] = await db
      .select()
      .from(driverRequests)
      .where(eq(driverRequests.id, completedRequestId));

    expect(acceptedRequest?.state).toBe("accepted");
    const completedEvents = await activityRows(completed.id);

    expect(
      completedEvents.filter(
        (event) => event.id === `request:${completedRequestId}:revoked`
      )
    ).toHaveLength(0);

    const [queuedDispatch] = await db
      .select()
      .from(requestEmailDispatches)
      .where(eq(requestEmailDispatches.id, completedRequest.dispatchId));

    expect(queuedDispatch?.status).toBe("queued");
  });
});

function activityRows(deliveryId: string) {
  return db
    .select()
    .from(deliveryActivityEvents)
    .where(eq(deliveryActivityEvents.deliveryId, deliveryId));
}

async function sendWithoutEnqueue(
  app: INestApplication,
  deliveryId: string,
  email: string
) {
  const [delivery] = await db
    .select({
      organizationId: deliveries.organizationId,
      createdBy: deliveries.createdBy,
    })
    .from(deliveries)
    .where(eq(deliveries.id, deliveryId));

  if (!delivery) {
    throw new Error("Expected the delivery to exist");
  }

  const requestResult = await app
    .get(BrokerDriverRequestsService)
    .sendTransaction(delivery.organizationId, deliveryId, delivery.createdBy, {
      email,
    });

  return {
    dispatchId: requestResult.dispatchId,
    requestResult: { ...requestResult, delivery },
  };
}

async function expectDispatchEvent(
  deliveryId: string,
  dispatchId: string,
  requestId: string,
  status: "queued" | "sent" | "failed" | "suppressed"
) {
  const rows = await activityRows(deliveryId);

  expect(
    rows.filter((row) => row.id === `dispatch:${dispatchId}:${status}`)
  ).toHaveLength(1);

  const [dispatch] = await db
    .select()
    .from(requestEmailDispatches)
    .where(eq(requestEmailDispatches.id, dispatchId));

  expect(dispatch?.status).toBe(status);

  expect(rows).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: `dispatch:${dispatchId}:${status}`,
        details: expect.objectContaining({
          kind: "email_dispatch",
          requestId,
          status,
        }),
      }),
    ])
  );
}

async function expectRequestRevocation(
  deliveryId: string,
  dispatchId: string,
  requestId: string
) {
  const [storedRequest] = await db
    .select()
    .from(driverRequests)
    .where(eq(driverRequests.id, requestId));

  expect(storedRequest?.state).toBe("revoked");
  const rows = await activityRows(deliveryId);

  expect(
    rows.filter((row) => row.id === `request:${requestId}:revoked`)
  ).toHaveLength(1);

  expect(
    rows.filter((row) => row.id === `dispatch:${dispatchId}:suppressed`)
  ).toHaveLength(1);

  const [dispatch] = await db
    .select()
    .from(requestEmailDispatches)
    .where(eq(requestEmailDispatches.id, dispatchId));

  expect(dispatch?.status).toBe("suppressed");
}
