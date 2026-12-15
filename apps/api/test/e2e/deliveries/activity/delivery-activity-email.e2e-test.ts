import { randomUUID } from "node:crypto";

import { sendDriverRequestMail } from "@roadvant/email";
import { eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";
import { z } from "zod";

import {
  requestEmailDispatches,
  deliveryActivityEvents,
} from "@/core/database/schemas";

import { drainOutbox } from "../../../helpers/outbox";
import { db } from "../../../helpers/test-database";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendDriverRequestMail: vi.fn<typeof sendDriverRequestMail>(),
}));

describe("delivery activity email dispatch (e2e)", () => {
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

  it.each(["sent", "failed", "unavailable"] as const)(
    "exposes cancellation email %s outcomes to the authorized broker",
    async (status) => {
      const delivery = await harness.createDelivery(`CANCELLATION-${status}`);
      const requestId = randomUUID();

      const failureSummary =
        status === "sent" ? null : "Cancellation mail was not sent";

      await db.insert(deliveryActivityEvents).values({
        id: `cancellation-email:${requestId}:${status}`,
        deliveryId: delivery.id,
        actorId: null,
        occurredAt: new Date(),
        details: {
          kind: "cancellation_email",
          requestId,
          status,
          failureSummary,
        },
      });

      const response = await request(harness.app.getHttpServer())
        .get(`/api/v1/deliveries/${delivery.id}/activity`)
        .set("Cookie", harness.brokerCookie)
        .expect(200);

      expect(response.body.data).toEqual([
        expect.objectContaining({
          kind: "cancellation_email",
          requestId,
          status,
          failureSummary,
        }),
      ]);
    }
  );

  it("returns queued and sent dispatch activity over HTTP", async () => {
    const { app, brokerCookie, createDelivery, send } = harness;
    const delivery = await createDelivery("ENABLED-ACTIVITY");
    const sent = await send(delivery.id, "enabled-activity@roadvant.test");
    const requestId = z.string().parse(sent.body.request.id);

    const dispatch = await vi.waitFor(async () => {
      // The send is queued by the outbox relay, which the suites drive.
      await drainOutbox(harness.app);

      const [row] = await db
        .select()
        .from(requestEmailDispatches)
        .where(eq(requestEmailDispatches.requestId, requestId));

      expect(row?.status).toBe("sent");

      return row;
    });

    if (!dispatch) {
      throw new Error("Expected the dispatch to finish sending");
    }

    const response = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${delivery.id}/activity`)
      .set("Cookie", brokerCookie)
      .query({ page: 1, pageSize: 10 })
      .expect(200);

    const dispatchEvents = response.body.data.filter(
      (event: { kind: string }) => event.kind === "email_dispatch"
    );

    expect(response.body.meta).toEqual({
      page: 1,
      pageCount: 1,
      pageSize: 10,
      total: 3,
    });

    expect(
      dispatchEvents.map((event: { id: string }) => event.id).toSorted()
    ).toEqual(
      [
        `dispatch:${dispatch.id}:queued`,
        `dispatch:${dispatch.id}:sent`,
      ].toSorted()
    );

    expect(
      dispatchEvents.map((event: { status: string }) => event.status).toSorted()
    ).toEqual(["queued", "sent"]);
  });
});
