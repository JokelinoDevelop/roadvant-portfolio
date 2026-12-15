import { sendDriverRequestMail } from "@roadvant/email";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";
import { z } from "zod";

import {
  deliveryStops,
  notificationDeliveries,
  notifications,
  users,
} from "@/core/database/schemas";

import { drainOutbox } from "../../helpers/outbox";
import { db } from "../../helpers/test-database";
import { createDeliveriesHarness } from "../helpers/deliveries-harness";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendDriverRequestMail: vi.fn<typeof sendDriverRequestMail>(),
}));

const DRIVER_EMAIL = "pushed-driver@roadvant.test";

/** The driver's notifications with their push status, oldest first. */
function driverNotifications() {
  return db
    .select({
      kind: notifications.kind,
      payload: notifications.payload,
      pushStatus: notificationDeliveries.status,
    })
    .from(notifications)
    .innerJoin(users, eq(users.id, notifications.recipientUserId))
    .leftJoin(
      notificationDeliveries,
      and(
        eq(notificationDeliveries.notificationId, notifications.id),
        eq(notificationDeliveries.channel, "push")
      )
    )
    .where(eq(users.email, DRIVER_EMAIL))
    .orderBy(notifications.createdAt);
}

describe("driver notifications (e2e)", () => {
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

  const server = () => harness.app.getHttpServer();

  async function sendRequest(loadNumber: string) {
    const delivery = await harness.createDelivery(loadNumber);
    const sent = await harness.send(delivery.id, DRIVER_EMAIL);

    return {
      deliveryId: delivery.id,
      requestId: z.string().parse(sent.body.request.id),
    };
  }

  it("tells the driver about a new request and its withdrawal, with the push skipped while push is off", async () => {
    await harness.verifiedDriver(DRIVER_EMAIL);
    const { deliveryId, requestId } = await sendRequest("PUSH-REVOKE");

    await request(server())
      .post(`/api/v1/deliveries/${deliveryId}/requests/${requestId}/revoke`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    await drainOutbox(harness.app);

    expect(await driverNotifications()).toEqual([
      {
        kind: "driver_request_received",
        payload: { loadNumber: "PUSH-REVOKE", requestId },
        pushStatus: "skipped",
      },
      {
        kind: "driver_request_withdrawn",
        payload: { loadNumber: "PUSH-REVOKE", requestId },
        pushStatus: "skipped",
      },
    ]);
  });

  it("tells the accepted driver about broker messages and stop changes", async () => {
    const driverCookie = await harness.verifiedDriver(DRIVER_EMAIL);
    const { deliveryId, requestId } = await sendRequest("PUSH-ACCEPTED");

    await request(server())
      .post(`/api/v1/driver/requests/${requestId}/accept`)
      .set("Cookie", driverCookie)
      .expect(200);

    await request(server())
      .post(`/api/v1/deliveries/${deliveryId}/messages`)
      .set("Cookie", harness.brokerCookie)
      .send({ body: "Gate code is 4412" })
      .expect(201);

    const [stop] = await db
      .select({ id: deliveryStops.id })
      .from(deliveryStops)
      .where(eq(deliveryStops.deliveryId, deliveryId))
      .limit(1);

    await request(server())
      .patch(`/api/v1/deliveries/${deliveryId}/stops/${stop?.id}`)
      .set("Cookie", harness.brokerCookie)
      .send({ instructions: "Use door 4" })
      .expect(200);

    await drainOutbox(harness.app);

    const notified = await driverNotifications();

    expect(notified.map(({ kind }) => kind)).toEqual([
      "driver_request_received",
      "driver_message_received",
      "driver_stops_changed",
    ]);
  });

  it("does not notify a request sent to an address with no verified account", async () => {
    await sendRequest("PUSH-NOBODY");
    await drainOutbox(harness.app);

    expect(await driverNotifications()).toEqual([]);
  });
});
