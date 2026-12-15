import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import { driverRequests, users } from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";
import {
  acceptForDriver,
  createForeignDelivery,
} from "../documents/documents.fixtures";

const checkInIdSchema = z.object({ id: z.uuid() });

function brokerPath(deliveryId: string) {
  return `/api/v1/deliveries/${deliveryId}/check-ins`;
}

function driverOpenPath(requestId: string) {
  return `/api/v1/driver/deliveries/${requestId}/check-in`;
}

function driverAnswerPath(requestId: string, checkInId: string) {
  return `/api/v1/driver/deliveries/${requestId}/check-ins/${checkInId}/answer`;
}

describe("driver check-ins (e2e)", () => {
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

  /** A delivery accepted and started by a new verified driver. */
  async function loadOnTheRoad(loadNumber: string) {
    const delivery = await harness.createDelivery(loadNumber);
    const email = `${randomUUID()}@driver.test`;
    const driverCookie = await harness.verifiedDriver(email);
    const requestId = await acceptForDriver(delivery.id, email);

    await db
      .update(driverRequests)
      .set({ startedAt: new Date() })
      .where(eq(driverRequests.id, requestId));

    return { deliveryId: delivery.id, driverCookie, requestId };
  }

  it("lets a dispatcher ask, the driver answer, and the delivery show the answer", async () => {
    const { deliveryId, driverCookie, requestId } =
      await loadOnTheRoad("CHECK-1");

    const asked = await request(server())
      .post(brokerPath(deliveryId))
      .set("Cookie", harness.brokerCookie)
      .expect(201);

    const { id } = checkInIdSchema.parse(asked.body);

    expect(asked.body).toMatchObject({ state: "open", trigger: "manual" });

    // One check-in waits at a time.
    await request(server())
      .post(brokerPath(deliveryId))
      .set("Cookie", harness.brokerCookie)
      .expect(409);

    const open = await request(server())
      .get(driverOpenPath(requestId))
      .set("Cookie", driverCookie)
      .expect(200);

    expect(open.body).toMatchObject({ checkIn: { id, state: "open" } });

    // Delays are a fixed set of choices.
    await request(server())
      .post(driverAnswerPath(requestId, id))
      .set("Cookie", driverCookie)
      .send({
        commandId: randomUUID(),
        answer: "stopped_traffic",
        delayMinutes: 45,
        note: null,
        position: null,
      })
      .expect(400);

    await request(server())
      .post(driverAnswerPath(requestId, id))
      .set("Cookie", driverCookie)
      .send({
        commandId: randomUUID(),
        answer: "stopped_traffic",
        delayMinutes: 30,
        note: null,
        position: null,
      })
      .expect(200);

    const detail = await request(server())
      .get(`/api/v1/deliveries/${deliveryId}`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(detail.body).toMatchObject({
      latestCheckIn: {
        id,
        state: "answered",
        answer: "stopped_traffic",
        delayMinutes: 30,
      },
    });

    await request(server())
      .get(driverOpenPath(requestId))
      .set("Cookie", driverCookie)
      .expect(200, { checkIn: null });
  });

  it("refuses a load whose driver has not started", async () => {
    const { deliveryId, requestId } = await loadOnTheRoad("CHECK-IDLE");

    await db
      .update(driverRequests)
      .set({ startedAt: null })
      .where(eq(driverRequests.id, requestId));

    await request(server())
      .post(brokerPath(deliveryId))
      .set("Cookie", harness.brokerCookie)
      .expect(409);
  });

  it("hides check-ins from other drivers and organizations", async () => {
    const { deliveryId, requestId } = await loadOnTheRoad("CHECK-OWN");
    const stranger = await loadOnTheRoad("CHECK-OTHER");

    const asked = await request(server())
      .post(brokerPath(deliveryId))
      .set("Cookie", harness.brokerCookie)
      .expect(201);

    const { id } = checkInIdSchema.parse(asked.body);

    await request(server())
      .get(driverOpenPath(requestId))
      .set("Cookie", stranger.driverCookie)
      .expect(404);

    await request(server())
      .post(driverAnswerPath(requestId, id))
      .set("Cookie", stranger.driverCookie)
      .send({
        commandId: randomUUID(),
        answer: "on_my_way",
        delayMinutes: null,
        note: null,
        position: null,
      })
      .expect(404);

    await request(server())
      .post(driverAnswerPath(stranger.requestId, id))
      .set("Cookie", stranger.driverCookie)
      .send({
        commandId: randomUUID(),
        answer: "on_my_way",
        delayMinutes: null,
        note: null,
        position: null,
      })
      .expect(404);

    // A driver is not an organization member, so the broker route is forbidden.
    await request(server())
      .post(brokerPath(deliveryId))
      .set("Cookie", stranger.driverCookie)
      .expect(403);

    const [admin] = await db.select({ id: users.id }).from(users).limit(1);
    const foreign = await createForeignDelivery(admin?.id ?? "");

    await request(server())
      .post(brokerPath(foreign.id))
      .set("Cookie", harness.brokerCookie)
      .expect(404);
  });
});
