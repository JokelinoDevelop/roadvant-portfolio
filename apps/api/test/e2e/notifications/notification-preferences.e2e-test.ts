import { sendDriverRequestMail } from "@roadvant/email";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";
import { z } from "zod";

import {
  deliveries,
  members,
  notificationDeliveries,
  notifications,
  users,
} from "@/core/database/schemas";

import { drainOutbox } from "../../helpers/outbox";
import { db } from "../../helpers/test-database";
import { TEST_ADMIN_EMAIL } from "../../helpers/test-environment";
import {
  signInAsRegularUser,
  signUpAsRegularUser,
} from "../helpers/auth-helper";
import { createDeliveriesHarness } from "../helpers/deliveries-harness";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendDriverRequestMail: vi.fn<typeof sendDriverRequestMail>(),
}));

const preferencesSchema = z.object({
  data: z.array(
    z.object({ kind: z.string(), inApp: z.boolean(), email: z.boolean() })
  ),
});

const COLLEAGUE_EMAIL = "prefs-colleague@roadvant.test";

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

/** Who was told the delivery's request was declined, and whether by email too. */
async function toldOfDecline(deliveryId: string) {
  const rows = await db
    .select({
      email: users.email,
      emailDelivery: notificationDeliveries.id,
    })
    .from(notifications)
    .innerJoin(users, eq(users.id, notifications.recipientUserId))
    .leftJoin(
      notificationDeliveries,
      and(
        eq(notificationDeliveries.notificationId, notifications.id),
        eq(notificationDeliveries.channel, "email")
      )
    )
    .where(
      and(
        eq(notifications.deliveryId, deliveryId),
        eq(notifications.kind, "request_declined")
      )
    );

  return rows
    .map((row) => ({ email: row.email, emailed: row.emailDelivery !== null }))
    .toSorted((left, right) => left.email.localeCompare(right.email));
}

describe("notification preference routes (e2e)", () => {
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

  /** A second member of the broker's organization, signed in. */
  async function colleague() {
    const delivery = await harness.createDelivery("PREFS-ORG");

    const [row] = await db
      .select({ organizationId: deliveries.organizationId })
      .from(deliveries)
      .where(eq(deliveries.id, delivery.id));

    await signUpAsRegularUser(harness.app, COLLEAGUE_EMAIL);

    await db.insert(members).values({
      organizationId: row?.organizationId ?? "",
      userId: await userIdOf(COLLEAGUE_EMAIL),
      role: "dispatcher",
    });

    return signInAsRegularUser(harness.app, COLLEAGUE_EMAIL);
  }

  async function preferencesOf(cookie: string) {
    const response = await request(server())
      .get("/api/v1/notification-preferences")
      .set("Cookie", cookie)
      .expect(200);

    return new Map(
      preferencesSchema
        .parse(response.body)
        .data.map(({ kind, ...choice }) => [kind, choice])
    );
  }

  it.each([
    ["get", "/api/v1/notification-preferences"],
    ["put", "/api/v1/notification-preferences"],
  ] as const)("rejects %s %s without a session", async (method, path) => {
    await request(server())[method](path).expect(401);
  });

  it("starts every kind in the inbox and emails only those that need action", async () => {
    const preferences = await preferencesOf(harness.brokerCookie);

    expect(preferences.size).toBe(14);

    expect(preferences.get("request_declined")).toEqual({
      inApp: true,
      email: true,
    });

    expect(preferences.get("stop_arrived")).toEqual({
      inApp: true,
      email: false,
    });

    // No reply to a check-in means calling the driver: emailed.
    expect(preferences.get("check_in_unanswered")).toEqual({
      inApp: true,
      email: true,
    });

    expect(preferences.get("check_in_answered")).toEqual({
      inApp: true,
      email: false,
    });

    // Geofence alerts are context, not tasks: inbox only.
    expect(preferences.get("zone_entered")).toEqual({
      inApp: true,
      email: false,
    });
  });

  it("changes only the signed-in user's choices", async () => {
    const colleagueCookie = await colleague();

    const saved = await request(server())
      .put("/api/v1/notification-preferences")
      .set("Cookie", colleagueCookie)
      .send({
        preferences: [{ kind: "stop_arrived", inApp: false, email: true }],
      })
      .expect(200);

    expect(
      preferencesSchema
        .parse(saved.body)
        .data.find(({ kind }) => kind === "stop_arrived")
    ).toEqual({ kind: "stop_arrived", inApp: false, email: false });

    const brokerPreferences = await preferencesOf(harness.brokerCookie);

    expect(brokerPreferences.get("stop_arrived")).toEqual({
      inApp: true,
      email: false,
    });
  });

  it("returns default email hours and saves the signed-in user's own", async () => {
    const before = await request(server())
      .get("/api/v1/notification-preferences")
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(before.body.emailHours).toEqual({
      enabled: false,
      startMinute: 480,
      endMinute: 1080,
      days: [1, 2, 3, 4, 5],
    });

    expect(before.body.timeZone).toEqual(expect.any(String));

    const saved = await request(server())
      .put("/api/v1/notification-preferences")
      .set("Cookie", harness.brokerCookie)
      .send({
        emailHours: {
          enabled: true,
          startMinute: 420,
          endMinute: 960,
          days: [6, 1, 2],
        },
      })
      .expect(200);

    expect(saved.body.emailHours).toEqual({
      enabled: true,
      startMinute: 420,
      endMinute: 960,
      days: [1, 2, 6],
    });

    const colleagueCookie = await colleague();

    const theirs = await request(server())
      .get("/api/v1/notification-preferences")
      .set("Cookie", colleagueCookie)
      .expect(200);

    expect(theirs.body.emailHours.enabled).toBe(false);
  });

  it("rejects hours that end before they start, an empty week and an empty change", async () => {
    for (const body of [
      {
        emailHours: {
          enabled: true,
          startMinute: 600,
          endMinute: 540,
          days: [1],
        },
      },
      {
        emailHours: {
          enabled: true,
          startMinute: 480,
          endMinute: 1080,
          days: [],
        },
      },
      {},
    ]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Supertest calls run one at a time against one app.
      await request(server())
        .put("/api/v1/notification-preferences")
        .set("Cookie", harness.brokerCookie)
        .send(body)
        .expect(400);
    }
  });

  it("rejects the same kind twice and kinds drivers get", async () => {
    for (const preferences of [
      [
        { kind: "running_late", inApp: true, email: true },
        { kind: "running_late", inApp: false, email: false },
      ],
      [{ kind: "driver_message_received", inApp: true, email: true }],
    ]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Supertest calls run one at a time against one app.
      await request(server())
        .put("/api/v1/notification-preferences")
        .set("Cookie", harness.brokerCookie)
        .send({ preferences })
        .expect(400);
    }
  });

  it("stops notifying only the member who muted a kind, and emails the one who kept it", async () => {
    const colleagueCookie = await colleague();

    await request(server())
      .put("/api/v1/notification-preferences")
      .set("Cookie", colleagueCookie)
      .send({
        preferences: [{ kind: "request_declined", inApp: false, email: false }],
      })
      .expect(200);

    const driverEmail = "prefs-driver@roadvant.test";
    const driverCookie = await harness.verifiedDriver(driverEmail);
    const delivery = await harness.createDelivery("PREFS-DECLINE");
    const sent = await harness.send(delivery.id, driverEmail);
    const requestId = z.string().parse(sent.body.request.id);

    await request(server())
      .post(`/api/v1/driver/requests/${requestId}/decline`)
      .set("Cookie", driverCookie)
      .expect(200);

    await drainOutbox(harness.app);

    expect(await toldOfDecline(delivery.id)).toEqual([
      { email: TEST_ADMIN_EMAIL, emailed: true },
    ]);
  });
});
