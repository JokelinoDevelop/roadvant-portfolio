import { randomUUID } from "node:crypto";

import { sendCustomerDelayMail } from "@roadvant/email";
import { eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";

import {
  deliveries,
  deliveryCustomerNotices,
  deliveryStops,
  deliveryTrackingLinks,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  driverRequests,
  users,
} from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { signUpAsRegularUser } from "../../helpers/auth-helper";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";
import { createForeignOrganizationDelivery } from "../tracking/history-fixtures";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendCustomerDelayMail: vi.fn<typeof sendCustomerDelayMail>(),
}));

const MINUTE_MS = 60_000;
const fromNow = (ms: number) => new Date(Date.now() + ms);

describe("customer delay notices (e2e)", () => {
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    harness = await createDeliveriesHarness();
  });

  beforeEach(async () => {
    await harness.reset();
    vi.mocked(sendCustomerDelayMail).mockReset();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  type NoticeBody = {
    recipients: string[];
    message?: string;
    includeTrackingLink?: boolean;
  };

  function sendNotice(
    deliveryId: string,
    body: NoticeBody,
    cookie = harness.brokerCookie
  ) {
    return request(harness.app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/customer-notices`)
      .set("Cookie", cookie)
      .send(body);
  }

  /**
   * An active delivery whose next stop (Denver time) closed its window and
   * whose open session routed to it 2 minutes ago, 75 minutes of driving out.
   */
  async function lateDelivery() {
    const { id } = await harness.createDelivery(`NOTICE-${randomUUID()}`);
    const email = `${randomUUID()}@notice.test`;
    await signUpAsRegularUser(harness.app, email);

    const [driver] = await db
      .select()
      .from(users)
      .where(eq(users.email, email));

    const [delivery] = await db
      .update(deliveries)
      .set({ status: "active", customerReference: "PO-77" })
      .where(eq(deliveries.id, id))
      .returning();

    const [nextStop] = await db
      .update(deliveryStops)
      .set({
        appointmentStart: fromNow(-90 * MINUTE_MS),
        appointmentEnd: fromNow(-30 * MINUTE_MS),
        city: "Aurora",
        region: "Colorado",
        timeZone: "America/Denver",
        geocodeStatus: "resolved",
        latitude: 39.7,
        longitude: -104.8,
      })
      .where(eq(deliveryStops.deliveryId, id))
      .returning();

    if (!(driver && delivery && nextStop)) {
      throw new Error("Missing notice fixture");
    }

    const [assignment] = await db
      .insert(driverRequests)
      .values({
        acceptedAt: new Date(),
        acceptedBy: driver.id,
        deliveryId: id,
        email,
        matchedUserId: driver.id,
        senderId: delivery.createdBy,
        state: "accepted",
      })
      .returning();

    if (!assignment) {
      throw new Error("Missing assignment fixture");
    }

    const sessionId = randomUUID();
    const pointAt = fromNow(-2 * MINUTE_MS);

    await db.insert(deliveryTrackingSessions).values({
      clientStartedAt: fromNow(-60 * MINUTE_MS),
      deliveryId: id,
      driverId: driver.id,
      id: sessionId,
      installationId: randomUUID(),
      organizationId: delivery.organizationId,
      remainingDistanceMeters: 120_000,
      remainingDurationSeconds: 75 * 60,
      remainingPointAt: pointAt,
      remainingStopId: nextStop.id,
      remainingStopLatitude: 39.7,
      remainingStopLongitude: -104.8,
      requestId: assignment.id,
      serverStartedAt: fromNow(-60 * MINUTE_MS),
    });

    await db.insert(deliveryTrackingPoints).values({
      accuracy: 8,
      capturedAt: pointAt,
      clientCapturedAt: pointAt,
      latitude: 39.9,
      longitude: -104.9,
      sequence: 1,
      sessionId,
    });

    return { id, stopId: nextStop.id };
  }

  it("emails the live ETA, records the notice and shows it on the delivery", async () => {
    const { id, stopId } = await lateDelivery();

    const sent = await sendNotice(id, {
      recipients: ["Receiving@Aurora.test"],
      message: "Traffic on I-25.",
    }).expect(201);

    expect(sent.body).toStrictEqual({
      notice: {
        id: expect.any(String),
        sentAt: expect.any(String),
        stopId,
        etaAt: expect.any(String),
        recipients: ["receiving@aurora.test"],
      },
      failedRecipients: [],
    });

    const [, mail] = vi.mocked(sendCustomerDelayMail).mock.calls[0] ?? [];

    expect(mail).toMatchObject({
      reference: "PO-77",
      stopPlace: "Aurora, Colorado",
      stopKind: "Pickup",
      message: "Traffic on I-25.",
      trackingUrl: expect.stringContaining("/t/"),
    });

    // The estimate reads in the stop's own zone.
    expect(mail?.etaText).toMatch(/M[SD]T, /u);

    // The recipient's link is a working tracking link that knows its recipient.
    const [link] = await db
      .select()
      .from(deliveryTrackingLinks)
      .where(eq(deliveryTrackingLinks.deliveryId, id));

    expect(link?.recipientEmail).toBe("receiving@aurora.test");

    const detail = await request(harness.app.getHttpServer())
      .get(`/api/v1/deliveries/${id}`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(detail.body.lastCustomerNotice).toStrictEqual({
      sentAt: sent.body.notice.sentAt,
      stopId,
      etaAt: sent.body.notice.etaAt,
      recipients: ["receiving@aurora.test"],
    });

    const activity = await request(harness.app.getHttpServer())
      .get(`/api/v1/deliveries/${id}/activity`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(activity.body.data).toContainEqual(
      expect.objectContaining({
        kind: "customer_notice",
        stopId,
        recipients: ["receiving@aurora.test"],
        actorName: expect.any(String),
      })
    );
  });

  it("records only the recipients the mail server accepted", async () => {
    const { id } = await lateDelivery();

    vi.mocked(sendCustomerDelayMail).mockImplementation((to) =>
      to === "bounce@aurora.test"
        ? Promise.reject(new Error("refused"))
        : // SAFETY: the service only awaits the send; it never reads the SMTP info.
          Promise.resolve(undefined as never)
    );

    const sent = await sendNotice(id, {
      recipients: ["dock@aurora.test", "bounce@aurora.test"],
      includeTrackingLink: false,
    }).expect(201);

    expect(sent.body.notice.recipients).toStrictEqual(["dock@aurora.test"]);
    expect(sent.body.failedRecipients).toStrictEqual(["bounce@aurora.test"]);

    expect(
      await db
        .select()
        .from(deliveryTrackingLinks)
        .where(eq(deliveryTrackingLinks.deliveryId, id))
    ).toStrictEqual([]);
  });

  it("fails and records nothing when no recipient accepted the mail", async () => {
    const { id } = await lateDelivery();

    vi.mocked(sendCustomerDelayMail).mockRejectedValue(new Error("down"));

    await sendNotice(id, {
      recipients: ["dock@aurora.test"],
      includeTrackingLink: false,
    }).expect(502);

    expect(
      await db
        .select()
        .from(deliveryCustomerNotices)
        .where(eq(deliveryCustomerNotices.deliveryId, id))
    ).toStrictEqual([]);
  });

  it("refuses a second notice within a few minutes", async () => {
    const { id } = await lateDelivery();

    await sendNotice(id, { recipients: ["dock@aurora.test"] }).expect(201);

    await sendNotice(id, { recipients: ["dock@aurora.test"] }).expect(429);

    expect(sendCustomerDelayMail).toHaveBeenCalledOnce();
  });

  it("refuses a load without a live estimate", async () => {
    const { id } = await harness.createDelivery("NOTICE-DRAFT");

    await sendNotice(id, { recipients: ["dock@aurora.test"] }).expect(409);

    expect(sendCustomerDelayMail).not.toHaveBeenCalled();
  });

  it("rejects duplicate recipients", async () => {
    const { id } = await lateDelivery();

    await sendNotice(id, {
      recipients: ["dock@aurora.test", "DOCK@aurora.test"],
    }).expect(400);
  });

  it("hides another organization's delivery", async () => {
    const foreign = await createForeignOrganizationDelivery(harness);

    await sendNotice(foreign.foreignDeliveryId, {
      recipients: ["dock@aurora.test"],
    }).expect(404);
  });
});
