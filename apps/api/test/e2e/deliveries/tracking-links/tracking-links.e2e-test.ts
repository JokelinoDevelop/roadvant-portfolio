import { randomUUID } from "node:crypto";

import { sendTrackingLinkMail } from "@roadvant/email";
import { AuthService } from "@thallesp/nestjs-better-auth";
import { eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";
import { z } from "zod";

import type { Auth } from "@/auth/auth.config";
import {
  deliveries,
  deliveryStops,
  deliveryTrackingLinks,
  organizations,
} from "@/core/database/schemas";
import { PUBLIC_TRACKING_RATE_LIMIT } from "@/deliveries/tracking-links/public-tracking.controller";
import { TRACKING_LINK_RETENTION_AFTER_TERMINAL_MS } from "@/deliveries/tracking-links/tracking-link-expiry";
import {
  generateTrackingLinkToken,
  hashTrackingLinkToken,
} from "@/deliveries/tracking-links/tracking-link-token";
import { trustProxy } from "@/env";

import { db } from "../../../helpers/test-database";
import {
  signInAsInitialAdmin,
  signUpAsRegularUser,
} from "../../helpers/auth-helper";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";
import {
  createForeignOrganizationDelivery,
  createHistoryDriver,
  createHistorySession,
  insertPoints,
} from "../tracking/history-fixtures";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendTrackingLinkMail: vi.fn<typeof sendTrackingLinkMail>(),
}));

type PermissionResponse = Awaited<
  ReturnType<AuthService<Auth>["api"]["hasPermission"]>
>;

const createdSchema = z.object({
  link: z.object({ id: z.uuid(), label: z.string().nullable() }),
  url: z.url(),
  emailStatus: z.enum(["not_requested", "sent", "failed"]),
});

const NOT_FOUND_BODY = {
  error: "Not Found",
  message: "Tracking link not found",
  statusCode: 404,
};

const listedSchema = z.object({
  data: z.array(
    z.object({
      id: z.uuid(),
      viewCount: z.number(),
      lastViewedAt: z.string().nullable(),
    })
  ),
});

function linksPath(deliveryId: string) {
  return `/api/v1/deliveries/${deliveryId}/tracking-links`;
}

function tokenOf(url: string) {
  return new URL(url).pathname.replace("/t/", "");
}

const DAY_MS = 24 * 60 * 60 * 1000;

describe("public tracking links (e2e)", () => {
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    harness = await createDeliveriesHarness();

    // As main.ts does; supertest connects over loopback, which is trusted.
    harness.app.getHttpAdapter().getInstance().set("trust proxy", trustProxy);
  });

  beforeEach(async () => {
    await harness.reset();
    vi.mocked(sendTrackingLinkMail).mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  function createLink(
    deliveryId: string,
    body: Record<string, string> = {},
    cookie = harness.brokerCookie
  ) {
    return request(harness.app.getHttpServer())
      .post(linksPath(deliveryId))
      .set("Cookie", cookie)
      .send(body);
  }

  function listLinks(deliveryId: string, cookie = harness.brokerCookie) {
    return request(harness.app.getHttpServer())
      .get(linksPath(deliveryId))
      .set("Cookie", cookie);
  }

  function revokeLink(
    deliveryId: string,
    linkId: string,
    cookie = harness.brokerCookie
  ) {
    return request(harness.app.getHttpServer())
      .delete(`${linksPath(deliveryId)}/${linkId}`)
      .set("Cookie", cookie);
  }

  async function createdLink(
    deliveryId: string,
    body: Record<string, string> = {}
  ) {
    const response = await createLink(deliveryId, body).expect(201);

    return createdSchema.parse(response.body);
  }

  async function listedLinks(deliveryId: string) {
    const response = await listLinks(deliveryId).expect(200);

    return listedSchema.parse(response.body).data;
  }

  function viewPublic(token: string) {
    return request(harness.app.getHttpServer()).get(
      `/api/v1/public/tracking/${token}`
    );
  }

  async function shareNewDelivery(loadNumber = `LOAD-${randomUUID()}`) {
    const delivery = await harness.createDelivery(loadNumber);

    const created = await createdLink(delivery.id, { label: "Receiver" });

    return { delivery, ...created, token: tokenOf(created.url) };
  }

  it("hands a link's URL back in the list, except for an older link whose token was random", async () => {
    const { delivery, link, url } = await shareNewDelivery();

    expect(url).toContain(`/t/${tokenOf(url)}`);

    // Made before URLs could be worked out again: only its hash is stored.
    const oldToken = generateTrackingLinkToken();

    const [{ createdBy } = { createdBy: "" }] = await db
      .select({ createdBy: deliveries.createdBy })
      .from(deliveries)
      .where(eq(deliveries.id, delivery.id));

    const [old] = await db
      .insert(deliveryTrackingLinks)
      .values({
        organizationId: harness.organizationId,
        deliveryId: delivery.id,
        label: "Older link",
        tokenHash: hashTrackingLinkToken(oldToken),
        createdBy,
      })
      .returning({ id: deliveryTrackingLinks.id });

    const listed = await listLinks(delivery.id).expect(200);

    expect(listed.body).toStrictEqual({
      data: [
        {
          id: link.id,
          label: "Receiver",
          createdAt: expect.any(String),
          lastViewedAt: null,
          viewCount: 0,
          url,
        },
        {
          id: old?.id,
          label: "Older link",
          createdAt: expect.any(String),
          lastViewedAt: null,
          viewCount: 0,
          url: null,
        },
      ],
    });

    // Both still open the public page.
    await viewPublic(tokenOf(url)).expect(200);
    await viewPublic(oldToken).expect(200);
  });

  it("serves only allow-listed fields and no driver, address or commercial data", async () => {
    const delivery = await harness.createDelivery("LOAD-PRIVATE");

    await db
      .update(deliveries)
      .set({
        status: "active",
        notes: "gate code 4411",
        rateCents: 123_456,
        customerReference: "PO-SHIPPER-9",
      })
      .where(eq(deliveries.id, delivery.id));

    await db
      .update(deliveryStops)
      .set({
        geocodeStatus: "resolved",
        latitude: 41.99731,
        longitude: 21.42803,
        instructions: "ask for Mira",
      })
      .where(eq(deliveryStops.deliveryId, delivery.id));

    const driver = await createHistoryDriver(harness.app, "Secret Driver");

    const session = await createHistorySession(delivery.id, driver, {
      endedAt: null,
      endReason: null,
    });

    await insertPoints(session.id, [
      {
        sequence: 0,
        capturedAt: new Date(Date.now() - 90_000),
        latitude: 41.55512,
        longitude: 21.14491,
      },
    ]);

    // What the organization chose to show its customers.
    await db
      .update(organizations)
      .set({ contactEmail: "dispatch@deliveries.test", contactPhone: "" })
      .where(eq(organizations.id, harness.organizationId));

    const { url } = await createdLink(delivery.id);

    const response = await viewPublic(tokenOf(url)).expect(200);

    expect(Object.keys(response.body).toSorted()).toStrictEqual([
      "contact",
      "etaAt",
      "generatedAt",
      "organizationName",
      "position",
      "reference",
      "routeLine",
      "status",
      "stops",
    ]);

    expect(response.body).toMatchObject({
      organizationName: "Deliveries Test",
      reference: "PO-SHIPPER-9",
      status: "active",
      // A phone cleared in settings is no phone.
      contact: { email: "dispatch@deliveries.test", phone: null },
      position: { latitude: 41.56, longitude: 21.14 },
      routeLine: [
        { latitude: 42, longitude: 21.43 },
        { latitude: 42, longitude: 21.43 },
      ],
    });

    expect(response.body.position.ageSeconds).toBeGreaterThanOrEqual(90);

    expect(Object.keys(response.body.stops[0]).toSorted()).toStrictEqual([
      "appointmentEnd",
      "appointmentStart",
      "arrivedAt",
      "city",
      "departedAt",
      "region",
      "timeZone",
      "type",
    ]);

    const serialized = JSON.stringify(response.body);

    for (const secret of [
      "Secret Driver",
      driver.email,
      "gate code 4411",
      "123456",
      "1 Main",
      "ask for Mira",
      "Origin",
      "41.99731",
      "41.55512",
      "LOAD-PRIVATE",
    ]) {
      expect(serialized).not.toContain(secret);
    }
  });

  it("hides the position once the delivery is completed", async () => {
    const { delivery, token } = await shareNewDelivery();
    const driver = await createHistoryDriver(harness.app, "Finished Driver");

    const session = await createHistorySession(delivery.id, driver, {
      endedAt: null,
      endReason: null,
    });

    await insertPoints(session.id, [{ sequence: 0, capturedAt: new Date() }]);

    await db
      .update(deliveries)
      .set({ status: "active" })
      .where(eq(deliveries.id, delivery.id));

    const active = await viewPublic(token).expect(200);

    expect(active.body.position).not.toBeNull();

    await db
      .update(deliveries)
      .set({ status: "completed", completedAt: new Date() })
      .where(eq(deliveries.id, delivery.id));

    const response = await viewPublic(token).expect(200);

    expect(response.body).toMatchObject({
      status: "completed",
      position: null,
    });
  });

  it("gives unknown, malformed, revoked and expired links the identical 404", async () => {
    const { delivery, link, token } = await shareNewDelivery();
    const expired = await shareNewDelivery();
    const revoked = await shareNewDelivery();

    await revokeLink(revoked.delivery.id, revoked.link.id).expect(204);

    await db
      .update(deliveries)
      .set({
        status: "completed",
        completedAt: new Date(
          Date.now() - TRACKING_LINK_RETENTION_AFTER_TERMINAL_MS - DAY_MS
        ),
      })
      .where(eq(deliveries.id, expired.delivery.id));

    await viewPublic(token).expect(200);
    expect(delivery.id).not.toBe(link.id);

    const responses = await Promise.all(
      ["A".repeat(43), "short", revoked.token, expired.token].map((value) =>
        viewPublic(value)
      )
    );

    for (const response of responses) {
      expect(response.status).toBe(404);
      expect(response.body).toStrictEqual(NOT_FOUND_BODY);
    }
  });

  it("keeps a link working inside the post-completion window and refuses new ones after it", async () => {
    const { delivery, token } = await shareNewDelivery();

    await db
      .update(deliveries)
      .set({
        status: "cancelled",
        cancelledAt: new Date(Date.now() - 6 * DAY_MS),
      })
      .where(eq(deliveries.id, delivery.id));

    await viewPublic(token).expect(200);

    await db
      .update(deliveries)
      .set({ cancelledAt: new Date(Date.now() - 8 * DAY_MS) })
      .where(eq(deliveries.id, delivery.id));

    await viewPublic(token).expect(404);
    await createLink(delivery.id).expect(409);

    await expect(listedLinks(delivery.id)).resolves.toStrictEqual([]);
  });

  it("stops serving a revoked link immediately and keeps the others working", async () => {
    const delivery = await harness.createDelivery("LOAD-TWO-LINKS");

    const first = await createdLink(delivery.id, { label: "Shipper" });

    const second = await createdLink(delivery.id, { label: "Receiver" });

    await viewPublic(tokenOf(first.url)).expect(200);
    await revokeLink(delivery.id, first.link.id).expect(204);
    await viewPublic(tokenOf(first.url)).expect(404);
    await viewPublic(tokenOf(second.url)).expect(200);
    await revokeLink(delivery.id, first.link.id).expect(204);

    const listed = await listLinks(delivery.id).expect(200);

    expect(
      listed.body.data.map((item: { id: string }) => item.id)
    ).toStrictEqual([second.link.id]);
  });

  it("records the visit on the link", async () => {
    const { delivery, token } = await shareNewDelivery();

    await viewPublic(token).expect(200);
    await viewPublic(token).expect(200);

    const [row] = await listedLinks(delivery.id);

    expect(row?.viewCount).toBe(1);
    expect(row?.lastViewedAt).toStrictEqual(expect.any(String));
  });

  it("emails the link, records activity, and reports a mail failure without losing the link", async () => {
    const delivery = await harness.createDelivery("LOAD-MAIL");

    vi.mocked(sendTrackingLinkMail).mockResolvedValueOnce(
      // SAFETY: The route only awaits completion of the mocked send.
      {} as Awaited<ReturnType<typeof sendTrackingLinkMail>>
    );

    const sent = await createdLink(delivery.id, {
      label: "Mail",
      email: "receiver@example.test",
    });

    expect(sent.emailStatus).toBe("sent");

    expect(sendTrackingLinkMail).toHaveBeenCalledWith(
      "receiver@example.test",
      expect.objectContaining({ trackingUrl: sent.url })
    );

    vi.mocked(sendTrackingLinkMail).mockRejectedValueOnce(
      new Error("smtp down")
    );

    const failed = await createdLink(delivery.id, {
      email: "other@example.test",
    });

    expect(failed.emailStatus).toBe("failed");

    await expect(listedLinks(delivery.id)).resolves.toHaveLength(2);

    await revokeLink(delivery.id, sent.link.id).expect(204);

    const activity = await request(harness.app.getHttpServer())
      .get(`/api/v1/deliveries/${delivery.id}/activity`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    const actions = activity.body.data
      .filter((event: { kind: string }) => event.kind === "tracking_link")
      .map((event: { action: string }) => event.action)
      .toSorted();

    expect(actions).toStrictEqual(["created", "created", "emailed", "revoked"]);
  });

  it("isolates broker endpoints by organization and delivery", async () => {
    const { ownDeliveryId, foreignDeliveryId } =
      await createForeignOrganizationDelivery(harness);

    const own = await createdLink(ownDeliveryId);

    await createLink(foreignDeliveryId).expect(404);
    await listLinks(foreignDeliveryId).expect(404);
    await revokeLink(foreignDeliveryId, own.link.id).expect(404);
    await revokeLink(ownDeliveryId, randomUUID()).expect(404);
    await viewPublic(tokenOf(own.url)).expect(200);
  });

  it("requires a session and the manage permission for every broker route", async () => {
    const delivery = await harness.createDelivery("LOAD-PERMISSIONS");

    const own = await createdLink(delivery.id);

    const server = harness.app.getHttpServer();

    await request(server).post(linksPath(delivery.id)).send({}).expect(401);
    await request(server).get(linksPath(delivery.id)).expect(401);

    await request(server)
      .delete(`${linksPath(delivery.id)}/${own.link.id}`)
      .expect(401);

    const outsiderCookie = await signUpAsRegularUser(
      harness.app,
      `${randomUUID()}@outsider.test`
    );

    await createLink(delivery.id, {}, outsiderCookie).expect(403);
    await listLinks(delivery.id, outsiderCookie).expect(403);
    await revokeLink(delivery.id, own.link.id, outsiderCookie).expect(403);

    const authService = harness.app.get<AuthService<Auth>>(AuthService);

    // SAFETY: The test controls only success and supplies the endpoint's null error result.
    const denied = { error: null, success: false } as PermissionResponse;

    vi.spyOn(authService.api, "hasPermission").mockResolvedValue(denied);

    await createLink(delivery.id).expect(403);
    await listLinks(delivery.id).expect(403);
    await revokeLink(delivery.id, own.link.id).expect(403);
    vi.restoreAllMocks();

    await viewPublic(tokenOf(own.url)).expect(200);
  });

  it("rate limits the public endpoint per client address", async () => {
    // A dedicated client address gives this case a fresh budget.
    const responses = await Promise.all(
      Array.from({ length: PUBLIC_TRACKING_RATE_LIMIT + 1 }, () =>
        viewPublic("A".repeat(43)).set("X-Forwarded-For", "203.0.113.9")
      )
    );

    const statuses = responses.map(({ status }) => status);

    expect(statuses.filter((status) => status === 404)).toHaveLength(
      PUBLIC_TRACKING_RATE_LIMIT
    );

    expect(statuses.filter((status) => status === 429)).toHaveLength(1);
  });

  it("gives each signed-in session behind one address its own budget", async () => {
    // Two sessions sharing an address, like visitors behind one office NAT or
    // pages the web server renders for different people.
    const sessions = [
      await signInAsInitialAdmin(harness.app),
      await signInAsInitialAdmin(harness.app),
    ];

    const responses = await Promise.all(
      sessions.flatMap((cookie) =>
        Array.from({ length: PUBLIC_TRACKING_RATE_LIMIT }, () =>
          viewPublic("B".repeat(43))
            .set("Cookie", cookie)
            .set("X-Forwarded-For", "203.0.113.10")
        )
      )
    );

    expect(responses.map(({ status }) => status)).not.toContain(429);
  });

  it("counts a forged session cookie against the address", async () => {
    const forged =
      "better-auth.session_token=forged.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA%3D";

    const responses = await Promise.all(
      Array.from({ length: PUBLIC_TRACKING_RATE_LIMIT + 1 }, () =>
        viewPublic("C".repeat(43))
          .set("Cookie", forged)
          .set("X-Forwarded-For", "203.0.113.11")
      )
    );

    const statuses = responses.map(({ status }) => status);

    expect(statuses.filter((status) => status === 429)).toHaveLength(1);
  });
});
