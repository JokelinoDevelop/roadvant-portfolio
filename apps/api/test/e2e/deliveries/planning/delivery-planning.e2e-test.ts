import { eq } from "drizzle-orm";
import request from "supertest";

import { deliveries } from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";
import { createMemberSession } from "../../helpers/organization-member";

describe("delivery planning HTTP contract", () => {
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

  const http = () => request(harness.app.getHttpServer());

  const get = (
    path: string,
    query: Record<string, string> = {},
    cookie = harness.brokerCookie
  ) =>
    http()
      .get(`/api/v1/deliveries/planning/${path}`)
      .query(query)
      .set("Cookie", cookie);

  it("suggests the number after the highest in the latest load's sequence", async () => {
    await expect(get("next-load-number").expect(200)).resolves.toMatchObject({
      body: { loadNumber: null },
    });

    await harness.createDelivery("CRF-0098");
    await harness.createDelivery("CRF-0041");

    const response = await get("next-load-number").expect(200);

    expect(response.body).toStrictEqual({ loadNumber: "CRF-0099" });
  });

  it("estimates each leg from the straight line when no routing provider is configured", async () => {
    const response = await get("route-estimate", {
      points: "33.749,-84.388;41.525,-88.0817;41.8781,-87.6298",
    }).expect(200);

    expect(response.body).toMatchObject({
      source: "estimated",
      legs: [
        {
          distanceMeters: expect.any(Number),
          durationSeconds: expect.any(Number),
        },
        {
          distanceMeters: expect.any(Number),
          durationSeconds: expect.any(Number),
        },
      ],
    });

    await get("route-estimate", { points: "33.749,-84.388" }).expect(400);
    await get("route-estimate", { points: "91,0;0,0" }).expect(400);
  });

  it("reads the lane's recent rates for roles that see rates, and not for dispatchers", async () => {
    const { id } = await harness.createDelivery("LANE-1");

    await db
      .update(deliveries)
      .set({ status: "completed", rateCents: 245_000, completedAt: new Date() })
      .where(eq(deliveries.id, id));

    const { body: customer } = await http()
      .get(`/api/v1/deliveries/${id}`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    const lane = {
      customerId: String(customer.customer.id),
      pickupCity: "Skopje",
      dropoffCity: "Ohrid",
    };

    const response = await get("lane-history", lane).expect(200);

    expect(response.body).toMatchObject({
      recentLoads: [
        { deliveryId: id, loadNumber: "LANE-1", rateCents: 245_000 },
      ],
      rates: { lowCents: 245_000, highCents: 245_000, suggestedCents: 245_000 },
      driverRuns: [],
    });

    await get("lane-history", { customerId: lane.customerId }).expect(400);

    const { cookie } = await createMemberSession(
      harness.app,
      harness.organizationId,
      "dispatcher"
    );

    await get("lane-history", lane, cookie).expect(403);
  });

  it("says address search is disabled while geocoding is off, after validating the text", async () => {
    const response = await get("address-search", { query: "Joliet" }).expect(
      200
    );

    expect(response.body).toStrictEqual({ status: "disabled", results: [] });

    await get("address-search", { query: "Jo" }).expect(400);
  });

  it("requires a session", async () => {
    await http()
      .get("/api/v1/deliveries/planning/next-load-number")
      .expect(401);
  });
});
