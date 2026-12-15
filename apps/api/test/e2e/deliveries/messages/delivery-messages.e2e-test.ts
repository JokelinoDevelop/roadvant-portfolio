import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import { deliveries, users } from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";
import {
  acceptForDriver,
  createForeignDelivery,
} from "../documents/documents.fixtures";

const messageIdSchema = z.object({ id: z.uuid() });

const attentionPageSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      attentionReasons: z.array(z.object({ kind: z.string() })),
    })
  ),
});

function brokerPath(deliveryId: string) {
  return `/api/v1/deliveries/${deliveryId}/messages`;
}

function driverPath(requestId: string) {
  return `/api/v1/driver/deliveries/${requestId}/messages`;
}

describe("delivery messages (e2e)", () => {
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

  /** A delivery accepted by a new verified driver. */
  async function assignedDelivery(loadNumber: string) {
    const delivery = await harness.createDelivery(loadNumber);
    const email = `${randomUUID()}@driver.test`;
    const driverCookie = await harness.verifiedDriver(email);
    const requestId = await acceptForDriver(delivery.id, email);

    return { deliveryId: delivery.id, driverCookie, requestId };
  }

  async function send(path: string, cookie: string, body: string) {
    const response = await request(server())
      .post(path)
      .set("Cookie", cookie)
      .send({ body })
      .expect(201);

    return messageIdSchema.parse(response.body).id;
  }

  it("lets the broker and the assigned driver chat with unread counts and Seen markers", async () => {
    const { deliveryId, driverCookie, requestId } =
      await assignedDelivery("CHAT-1");

    const brokerMessageId = await send(
      brokerPath(deliveryId),
      harness.brokerCookie,
      "  Gate code is 4412  "
    );

    const driverUnread = await request(server())
      .get("/api/v1/driver/messages/unread")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(driverUnread.body).toEqual({
      data: [{ requestId, deliveryId, unreadCount: 1 }],
    });

    const driverView = await request(server())
      .get(driverPath(requestId))
      .set("Cookie", driverCookie)
      .expect(200);

    expect(driverView.body).toEqual({
      data: [
        {
          id: brokerMessageId,
          body: "Gate code is 4412",
          senderRole: "broker",
          sender: { id: expect.any(String), name: expect.any(String) },
          sentByMe: false,
          createdAt: expect.any(String),
        },
      ],
      nextCursor: null,
      canSend: true,
      seenMessageId: null,
      context: {
        loadNumber: "CHAT-1",
        organizationName: expect.any(String),
        driverName: expect.any(String),
      },
    });

    await request(server())
      .post(`${driverPath(requestId)}/read`)
      .set("Cookie", driverCookie)
      .send({ messageId: brokerMessageId })
      .expect(204);

    await request(server())
      .get("/api/v1/driver/messages/unread")
      .set("Cookie", driverCookie)
      .expect(200, { data: [] });

    const driverMessageId = await send(
      driverPath(requestId),
      driverCookie,
      "Thanks, arriving in 10"
    );

    const brokerUnread = await request(server())
      .get("/api/v1/deliveries/messages/unread")
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(brokerUnread.body).toEqual({
      data: [{ deliveryId, unreadCount: 1 }],
    });

    const brokerView = await request(server())
      .get(brokerPath(deliveryId))
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(brokerView.body).toMatchObject({
      data: [
        { id: driverMessageId, senderRole: "driver", sentByMe: false },
        { id: brokerMessageId, senderRole: "broker", sentByMe: true },
      ],
      // The driver read the broker's message before replying.
      seenMessageId: brokerMessageId,
    });
  });

  it("puts unread driver messages in the reader's Needs attention until they read them", async () => {
    const { deliveryId, driverCookie, requestId } =
      await assignedDelivery("CHAT-ATTENTION");

    const driverMessageId = await send(
      driverPath(requestId),
      driverCookie,
      "Gate is closed, who do I call?"
    );

    const attentionKinds = async () => {
      const { body } = await request(server())
        .get("/api/v1/deliveries")
        .query({ view: "attention" })
        .set("Cookie", harness.brokerCookie)
        .expect(200);

      const row = attentionPageSchema
        .parse(body)
        .data.find(({ id }) => id === deliveryId);

      return row?.attentionReasons.map(({ kind }) => kind) ?? [];
    };

    await expect(attentionKinds()).resolves.toContain("unread_messages");

    await request(server())
      .post(`${brokerPath(deliveryId)}/read`)
      .set("Cookie", harness.brokerCookie)
      .send({ messageId: driverMessageId })
      .expect(204);

    await expect(attentionKinds()).resolves.not.toContain("unread_messages");
  });

  it("pages older messages with the cursor", async () => {
    const { deliveryId } = await assignedDelivery("CHAT-PAGE");

    for (const body of ["one", "two", "three"]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Messages are sent in order.
      await send(brokerPath(deliveryId), harness.brokerCookie, body);
    }

    const first = await request(server())
      .get(brokerPath(deliveryId))
      .query({ limit: 2 })
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(first.body.data.map((m: { body: string }) => m.body)).toEqual([
      "three",
      "two",
    ]);

    const second = await request(server())
      .get(brokerPath(deliveryId))
      .query({ limit: 2, cursor: first.body.nextCursor })
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(second.body).toMatchObject({
      data: [{ body: "one" }],
      nextCursor: null,
    });
  });

  it("denies drivers of other deliveries, pending offers and other organizations", async () => {
    const { deliveryId, requestId } = await assignedDelivery("CHAT-OWN");
    await send(brokerPath(deliveryId), harness.brokerCookie, "Private");

    const stranger = await assignedDelivery("CHAT-OTHER");

    await request(server())
      .get(driverPath(requestId))
      .set("Cookie", stranger.driverCookie)
      .expect(404);

    await request(server())
      .post(driverPath(requestId))
      .set("Cookie", stranger.driverCookie)
      .send({ body: "Hello?" })
      .expect(404);

    const offered = await harness.createDelivery("CHAT-OFFER");
    const offerEmail = `${randomUUID()}@driver.test`;
    const offerCookie = await harness.verifiedDriver(offerEmail);
    const offer = await harness.send(offered.id, offerEmail);

    await request(server())
      .get(driverPath(offer.body.request.id))
      .set("Cookie", offerCookie)
      .expect(404);

    // A driver is not an organization member, so broker routes are forbidden.
    await request(server())
      .get(brokerPath(deliveryId))
      .set("Cookie", stranger.driverCookie)
      .expect(403);

    const [admin] = await db.select({ id: users.id }).from(users).limit(1);
    const foreign = await createForeignDelivery(admin?.id ?? "");

    await request(server())
      .get(brokerPath(foreign.id))
      .set("Cookie", harness.brokerCookie)
      .expect(404);

    await request(server())
      .post(brokerPath(foreign.id))
      .set("Cookie", harness.brokerCookie)
      .send({ body: "Hi" })
      .expect(404);
  });

  it("cuts off a revoked driver and shows the replacement driver the whole history", async () => {
    const { deliveryId, driverCookie, requestId } =
      await assignedDelivery("CHAT-REVOKE");

    await send(driverPath(requestId), driverCookie, "Loaded and rolling");

    await request(server())
      .post(`/api/v1/deliveries/${deliveryId}/requests/${requestId}/revoke`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    await request(server())
      .get(driverPath(requestId))
      .set("Cookie", driverCookie)
      .expect(404);

    await request(server())
      .post(driverPath(requestId))
      .set("Cookie", driverCookie)
      .send({ body: "Still here?" })
      .expect(404);

    const replacementEmail = `${randomUUID()}@driver.test`;
    const replacementCookie = await harness.verifiedDriver(replacementEmail);

    const replacementRequestId = await acceptForDriver(
      deliveryId,
      replacementEmail
    );

    const history = await request(server())
      .get(driverPath(replacementRequestId))
      .set("Cookie", replacementCookie)
      .expect(200);

    expect(history.body.data).toMatchObject([
      { body: "Loaded and rolling", senderRole: "driver", sentByMe: false },
    ]);
  });

  it("keeps the thread readable but read-only once the delivery is closed", async () => {
    const { deliveryId, driverCookie, requestId } =
      await assignedDelivery("CHAT-CLOSED");

    await send(brokerPath(deliveryId), harness.brokerCookie, "Last call");

    await db
      .update(deliveries)
      .set({ status: "completed" })
      .where(eq(deliveries.id, deliveryId));

    await request(server())
      .get(driverPath(requestId))
      .set("Cookie", driverCookie)
      .expect(200)
      .expect(({ body }) => expect(body.canSend).toBe(false));

    await request(server())
      .post(driverPath(requestId))
      .set("Cookie", driverCookie)
      .send({ body: "Delivered" })
      .expect(409);

    await request(server())
      .post(brokerPath(deliveryId))
      .set("Cookie", harness.brokerCookie)
      .send({ body: "Thanks" })
      .expect(409);

    const cancelled = await assignedDelivery("CHAT-CANCELLED");

    await request(server())
      .post(`/api/v1/deliveries/${cancelled.deliveryId}/cancel`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    await request(server())
      .get(brokerPath(cancelled.deliveryId))
      .set("Cookie", harness.brokerCookie)
      .expect(200)
      .expect(({ body }) => expect(body.canSend).toBe(false));

    // The driver the cancellation released keeps reading, but cannot write;
    // the thread still names the load for a header without the detail.
    await request(server())
      .get(driverPath(cancelled.requestId))
      .set("Cookie", cancelled.driverCookie)
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          canSend: false,
          context: { loadNumber: "CHAT-CANCELLED", driverName: null },
        })
      );

    await request(server())
      .post(driverPath(cancelled.requestId))
      .set("Cookie", cancelled.driverCookie)
      .send({ body: "Why was it cancelled?" })
      .expect(409);

    const history = await request(server())
      .get("/api/v1/driver/deliveries")
      .query({ view: "history" })
      .set("Cookie", cancelled.driverCookie)
      .expect(200);

    expect(history.body.data).toMatchObject([
      { id: cancelled.requestId, deliveryStatus: "cancelled" },
    ]);
  });

  it("keeps a driver revoked before cancellation out of the cancelled thread", async () => {
    const { deliveryId, driverCookie, requestId } = await assignedDelivery(
      "CHAT-REVOKED-THEN-CANCELLED"
    );

    await request(server())
      .post(`/api/v1/deliveries/${deliveryId}/requests/${requestId}/revoke`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    await request(server())
      .post(`/api/v1/deliveries/${deliveryId}/cancel`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    await request(server())
      .get(driverPath(requestId))
      .set("Cookie", driverCookie)
      .expect(404);

    await request(server())
      .get("/api/v1/driver/deliveries")
      .query({ view: "history" })
      .set("Cookie", driverCookie)
      .expect(200)
      .expect(({ body }) => expect(body.data).toEqual([]));
  });

  it("rejects blank and oversized messages and malformed cursors", async () => {
    const { deliveryId } = await assignedDelivery("CHAT-VALIDATION");

    await request(server())
      .post(brokerPath(deliveryId))
      .set("Cookie", harness.brokerCookie)
      .send({ body: "   " })
      .expect(400);

    await request(server())
      .post(brokerPath(deliveryId))
      .set("Cookie", harness.brokerCookie)
      .send({ body: "x".repeat(2001) })
      .expect(400);

    await request(server())
      .get(brokerPath(deliveryId))
      .query({ cursor: "not-a-cursor" })
      .set("Cookie", harness.brokerCookie)
      .expect(400);
  });
});
