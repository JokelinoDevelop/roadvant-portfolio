import { randomUUID } from "node:crypto";

import { sendDriverRequestMail } from "@roadvant/email";
import { eq, isNull } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";
import { z } from "zod";

import {
  deliveries,
  deliveryStops,
  members,
  notifications,
  users,
} from "@/core/database/schemas";

import { drainOutbox } from "../../helpers/outbox";
import { db } from "../../helpers/test-database";
import { TEST_ADMIN_EMAIL } from "../../helpers/test-environment";
import { createAdminOrganization } from "../helpers/admin-organization";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { createDeliveriesHarness } from "../helpers/deliveries-harness";
import { createMemberSession } from "../helpers/organization-member";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendDriverRequestMail: vi.fn<typeof sendDriverRequestMail>(),
}));

const unreadCountSchema = z.object({ count: z.number() });

const unreadByDeliverySchema = z.object({
  data: z.array(
    z.object({
      deliveryId: z.string(),
      count: z.number(),
      headline: z.object({ id: z.string() }),
    })
  ),
});

const pageSchema = z.object({
  data: z.array(z.object({ id: z.string(), kind: z.string() })),
  nextCursor: z.string().nullable(),
});

async function userIdOf(email: string) {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));

  if (!user) {
    throw new Error(`User ${email} missing`);
  }

  return user.id;
}

async function organizationOf(deliveryId: string) {
  const [delivery] = await db
    .select({ organizationId: deliveries.organizationId })
    .from(deliveries)
    .where(eq(deliveries.id, deliveryId));

  if (!delivery) {
    throw new Error("Delivery missing");
  }

  return delivery.organizationId;
}

/** A stored notification, as the writer would have left it. */
async function insertNotification(input: {
  organizationId: string;
  recipientUserId: string;
  createdAt?: Date;
  deliveryId?: string;
  kind?: "location_lost" | "delivery_completed";
}) {
  const [row] = await db
    .insert(notifications)
    .values({
      organizationId: input.organizationId,
      recipientUserId: input.recipientUserId,
      deliveryId: input.deliveryId,
      kind: input.kind ?? "location_lost",
      payload: { loadNumber: "L-1" },
      dedupeKey: randomUUID(),
      createdAt: input.createdAt,
    })
    .returning({ id: notifications.id });

  if (!row) {
    throw new Error("Notification fixture was not created");
  }

  return row.id;
}

function completionNotifications() {
  return db
    .select({
      recipientUserId: notifications.recipientUserId,
      payload: notifications.payload,
    })
    .from(notifications)
    .where(eq(notifications.kind, "delivery_completed"));
}

describe("notification routes (e2e)", () => {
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

  async function unreadCount(cookie: string) {
    const response = await request(server())
      .get("/api/v1/notifications/unread-count")
      .set("Cookie", cookie)
      .expect(200);

    return unreadCountSchema.parse(response.body).count;
  }

  /**
   * The broker's own notification in their active organization, a
   * colleague's in the same organization, and the broker's own in a second
   * organization they also own.
   */
  async function scopeFixture() {
    const delivery = await harness.createDelivery("NOTIFY-SCOPE");
    const organizationId = await organizationOf(delivery.id);
    const adminId = await userIdOf(TEST_ADMIN_EMAIL);
    const colleagueEmail = "colleague@roadvant.test";

    await signUpAsRegularUser(harness.app, colleagueEmail);
    const colleagueId = await userIdOf(colleagueEmail);

    await db
      .insert(members)
      .values({ organizationId, userId: colleagueId, role: "dispatcher" });

    const other = await createAdminOrganization(harness.app, "notify-other");

    const fixture = {
      own: await insertNotification({
        organizationId,
        recipientUserId: adminId,
      }),
      colleagues: await insertNotification({
        organizationId,
        recipientUserId: colleagueId,
      }),
      otherOrganization: await insertNotification({
        organizationId: other.organizationId,
        recipientUserId: adminId,
      }),
    };

    await request(server())
      .post("/api/auth/organization/set-active")
      .set("Cookie", harness.brokerCookie)
      .send({ organizationId })
      .expect(200);

    return { ...fixture, brokerCookie: harness.brokerCookie };
  }

  async function listPage(query: string) {
    const response = await request(server())
      .get(`/api/v1/notifications${query}`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    return pageSchema.parse(response.body);
  }

  it.each([
    ["get", "/api/v1/notifications"],
    ["get", "/api/v1/notifications/unread-count"],
    ["get", "/api/v1/notifications/unread-by-delivery"],
    ["post", `/api/v1/notifications/${randomUUID()}/read`],
    ["post", "/api/v1/notifications/read-all"],
  ] as const)("rejects %s %s without a session", async (method, path) => {
    await request(server())[method](path).expect(401);
  });

  it("tells the broker when a driver declines their request", async () => {
    const { brokerCookie, createDelivery, send, verifiedDriver } = harness;
    const email = "decliner@roadvant.test";
    const driverCookie = await verifiedDriver(email);
    const delivery = await createDelivery("NOTIFY-DECLINE");
    const sent = await send(delivery.id, email);
    const requestId = z.string().parse(sent.body.request.id);

    await request(server())
      .post(`/api/v1/driver/requests/${requestId}/decline`)
      .set("Cookie", driverCookie)
      .expect(200);

    await drainOutbox(harness.app);

    expect(await unreadCount(brokerCookie)).toBe(1);

    const listed = await request(server())
      .get("/api/v1/notifications")
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(listed.body.data).toEqual([
      expect.objectContaining({
        kind: "request_declined",
        deliveryId: delivery.id,
        payload: { loadNumber: "NOTIFY-DECLINE", driverEmail: email },
        readAt: null,
      }),
    ]);
  });

  it("tells the other members that a delivery was completed, after commit and once", async () => {
    const delivery = await harness.createDelivery("NOTIFY-COMPLETE");

    // A colleague who sees every customer, as members do without teams.
    const { userId: colleagueId } = await createMemberSession(
      harness.app,
      await organizationOf(delivery.id),
      "dispatcher",
      "completion-colleague@roadvant.test"
    );

    await db
      .update(deliveries)
      .set({ status: "awaiting_driver" })
      .where(eq(deliveries.id, delivery.id));

    await db
      .update(deliveryStops)
      .set({ departedAt: new Date() })
      .where(eq(deliveryStops.deliveryId, delivery.id));

    await request(server())
      .post(`/api/v1/deliveries/${delivery.id}/complete`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    // Recorded as a fact; the notification follows when the relay runs.
    expect(await completionNotifications()).toEqual([]);

    await drainOutbox(harness.app);
    await drainOutbox(harness.app);

    // The broker who completed it is not told about their own action.
    expect(await completionNotifications()).toEqual([
      {
        recipientUserId: colleagueId,
        payload: { loadNumber: "NOTIFY-COMPLETE" },
      },
    ]);
  });

  it("pages the reader's notifications newest first", async () => {
    const delivery = await harness.createDelivery("NOTIFY-PAGES");
    const organizationId = await organizationOf(delivery.id);
    const adminId = await userIdOf(TEST_ADMIN_EMAIL);
    const ids: string[] = [];

    for (const minute of [1, 2, 3]) {
      ids.push(
        // oxlint-disable-next-line eslint/no-await-in-loop -- Insert in a known order.
        await insertNotification({
          organizationId,
          recipientUserId: adminId,
          createdAt: new Date(`2026-11-16T10:0${minute}:00Z`),
        })
      );
    }

    const first = await listPage("?limit=2");

    expect(first.data.map((item) => item.id)).toEqual([ids[2], ids[1]]);

    const second = await listPage(`?limit=2&cursor=${first.nextCursor}`);

    expect(second.data.map((item) => item.id)).toEqual([ids[0]]);
    expect(second.nextCursor).toBeNull();
  });

  it("never reads or marks another user's or another organization's notification", async () => {
    const { brokerCookie, own, colleagues, otherOrganization } =
      await scopeFixture();

    const listed = await listPage("");

    expect(listed.data.map((item) => item.id)).toEqual([own]);

    for (const id of [colleagues, otherOrganization, randomUUID()]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Supertest calls run one at a time against one app.
      await request(server())
        .post(`/api/v1/notifications/${id}/read`)
        .set("Cookie", brokerCookie)
        .expect(404);
    }

    // Marking twice proves the route is idempotent.
    await request(server())
      .post(`/api/v1/notifications/${own}/read`)
      .set("Cookie", brokerCookie)
      .expect(204);

    await request(server())
      .post(`/api/v1/notifications/${own}/read`)
      .set("Cookie", brokerCookie)
      .expect(204);

    expect(await unreadCount(brokerCookie)).toBe(0);

    expect(await unreadIds()).toEqual(
      [colleagues, otherOrganization].toSorted()
    );
  });

  it("counts, lists and marks read one delivery's notifications apart from the rest", async () => {
    const busy = await harness.createDelivery("NOTIFY-BUSY");
    const quiet = await harness.createDelivery("NOTIFY-QUIET");
    const organizationId = await organizationOf(busy.id);
    const recipientUserId = await userIdOf(TEST_ADMIN_EMAIL);
    const about = { organizationId, recipientUserId };

    // The older one waits on the office, so it speaks for the load.
    const first = await insertNotification({
      ...about,
      createdAt: new Date(Date.now() - 60_000),
      deliveryId: busy.id,
    });

    const second = await insertNotification({
      ...about,
      deliveryId: busy.id,
      kind: "delivery_completed",
    });

    const other = await insertNotification({ ...about, deliveryId: quiet.id });

    const counts = await request(server())
      .get("/api/v1/notifications/unread-by-delivery")
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(unreadByDeliverySchema.parse(counts.body).data).toEqual(
      expect.arrayContaining([
        { count: 2, deliveryId: busy.id, headline: { id: first } },
        { count: 1, deliveryId: quiet.id, headline: { id: other } },
      ])
    );

    const listed = await listPage(`?deliveryId=${busy.id}`);

    expect(listed.data.map((item) => item.id).toSorted()).toEqual(
      [first, second].toSorted()
    );

    await request(server())
      .post(`/api/v1/notifications/read-all?deliveryId=${busy.id}`)
      .set("Cookie", harness.brokerCookie)
      .expect(204);

    expect(await unreadIds()).toEqual([other]);
  });

  it("marks all read in the active organization only", async () => {
    const { brokerCookie, colleagues, otherOrganization } =
      await scopeFixture();

    await request(server())
      .post("/api/v1/notifications/read-all")
      .set("Cookie", brokerCookie)
      .expect(204);

    expect(await unreadCount(brokerCookie)).toBe(0);

    expect(await unreadIds()).toEqual(
      [colleagues, otherOrganization].toSorted()
    );
  });
});

async function unreadIds() {
  const rows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(isNull(notifications.readAt));

  return rows.map((row) => row.id).toSorted();
}
