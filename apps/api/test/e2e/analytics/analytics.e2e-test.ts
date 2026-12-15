import type { INestApplication } from "@nestjs/common";
import request from "supertest";

import { deliveries } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { createE2eCustomer } from "../helpers/customer";
import { createMemberSession } from "../helpers/organization-member";
import { resetE2eState } from "../helpers/reset-state";

const RANGE = "from=2026-11-01&to=2026-11-07";

describe("analytics HTTP contract", () => {
  let app: INestApplication;
  let cookie: string;
  let organizationId: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
    const organization = await createAdminOrganization(app, "analytics");

    ({ ownerCookie: cookie, organizationId } = organization);
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (query: string) =>
    request(app.getHttpServer())
      .get(`/api/v1/analytics?${query}`)
      .set("Cookie", cookie);

  it("returns the report shape with zero-filled daily trend for an empty range", async () => {
    const { body } = await get(RANGE).expect(200);

    expect(body.range).toEqual({
      from: "2026-11-01",
      to: "2026-11-07",
      timeZone: "America/Chicago",
    });

    expect(body.summary.deliveries).toEqual({
      completed: 0,
      cancelled: 0,
      active: 0,
    });

    expect(body.summary.pickup.onTime.percent).toBeNull();
    expect(body.summary.detentionThresholdMinutes).toBe(120);
    expect(body.trend.granularity).toBe("day");
    expect(body.trend.points).toHaveLength(7);
    expect(body.drivers).toEqual([]);
    expect(body.customers).toEqual([]);
  });

  it("reports completed deliveries by customer", async () => {
    const customer = await createE2eCustomer(app, cookie);

    await db.insert(deliveries).values({
      organizationId,
      customerId: customer.id,
      createdBy: customer.createdBy,
      loadNumber: "E2E-1",
      status: "completed",
      completedAt: new Date("2026-11-03T18:00:00Z"),
    });

    const { body } = await get(RANGE).expect(200);

    expect(body.summary.deliveries.completed).toBe(1);

    expect(body.customers).toEqual([
      expect.objectContaining({
        customerId: customer.id,
        name: customer.name,
        completed: 1,
      }),
    ]);
  });

  describe("revenue, carrier cost and margin", () => {
    async function seedPaidLoads() {
      const customer = await createE2eCustomer(app, cookie);

      const { body: carrier } = await request(app.getHttpServer())
        .post("/api/v1/carriers")
        .set("Cookie", cookie)
        .send({ name: "Swift Haulers" })
        .expect(201);

      await db.insert(deliveries).values([
        {
          organizationId,
          customerId: customer.id,
          createdBy: customer.createdBy,
          loadNumber: "PAY-1",
          status: "completed",
          completedAt: new Date("2026-11-03T18:00:00Z"),
          carrierId: carrier.id,
          rateCents: 200_000,
          carrierRateCents: 170_000,
        },
        // Moved by the organization's own driver: revenue without carrier cost.
        {
          organizationId,
          customerId: customer.id,
          createdBy: customer.createdBy,
          loadNumber: "PAY-2",
          status: "completed",
          completedAt: new Date("2026-11-04T18:00:00Z"),
          rateCents: 100_000,
        },
      ]);

      return { customer, carrierId: String(carrier.id) };
    }

    it("reports them to roles that may see carrier pay, the margin over loads with both rates", async () => {
      const { customer, carrierId } = await seedPaidLoads();

      const { body } = await get(RANGE).expect(200);

      expect(body.summary.financials).toStrictEqual({
        revenueCents: 300_000,
        carrierCostCents: 170_000,
        marginCents: 30_000,
        marginLoadCount: 1,
      });

      expect(body.customers).toEqual([
        expect.objectContaining({
          customerId: customer.id,
          marginCents: 30_000,
        }),
      ]);

      expect(body.carriers).toEqual([
        expect.objectContaining({ carrierId, marginCents: 30_000 }),
      ]);
    });

    it("reports a null margin while no load has both rates", async () => {
      const customer = await createE2eCustomer(app, cookie);

      const { body: carrier } = await request(app.getHttpServer())
        .post("/api/v1/carriers")
        .set("Cookie", cookie)
        .send({ name: "Rate Only Haulers" })
        .expect(201);

      await db.insert(deliveries).values([
        {
          organizationId,
          customerId: customer.id,
          createdBy: customer.createdBy,
          loadNumber: "PAY-3",
          status: "completed",
          completedAt: new Date("2026-11-03T18:00:00Z"),
          rateCents: 100_000,
        },
        {
          organizationId,
          customerId: customer.id,
          createdBy: customer.createdBy,
          loadNumber: "PAY-4",
          status: "completed",
          completedAt: new Date("2026-11-04T18:00:00Z"),
          carrierId: carrier.id,
          carrierRateCents: 80_000,
        },
      ]);

      const { body } = await get(RANGE).expect(200);

      expect(body.summary.financials).toStrictEqual({
        revenueCents: 100_000,
        carrierCostCents: 80_000,
        marginCents: null,
        marginLoadCount: 0,
      });

      expect(body.customers).toEqual([
        expect.objectContaining({ customerId: customer.id, marginCents: null }),
      ]);

      expect(body.carriers).toEqual([
        expect.objectContaining({ carrierId: carrier.id, marginCents: null }),
      ]);
    });

    it("leaves them out for a role that cannot read rates", async () => {
      await seedPaidLoads();

      const dispatcher = await createMemberSession(
        app,
        organizationId,
        "dispatcher"
      );

      const { body } = await request(app.getHttpServer())
        .get(`/api/v1/analytics?${RANGE}`)
        .set("Cookie", dispatcher.cookie)
        .expect(200);

      expect(body.summary.deliveries.completed).toBe(2);
      expect(body.summary.financials).toBeNull();
      expect(body.customers[0].marginCents).toBeNull();
      expect(body.carriers[0].marginCents).toBeNull();
    });
  });

  it.each([
    ["missing dates", ""],
    ["malformed date", "from=11/01/2026&to=2026-11-07"],
    ["reversed range", "from=2026-11-07&to=2026-11-01"],
    ["range over 366 days", "from=2025-01-01&to=2026-01-02"],
  ])("rejects %s", async (_label, query) => {
    await get(query).expect(400);
  });

  it("denies anonymous callers and users without an active organization", async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/analytics?${RANGE}`)
      .expect(401);

    const regular = await signUpAsRegularUser(app);

    await request(app.getHttpServer())
      .get(`/api/v1/analytics?${RANGE}`)
      .set("Cookie", regular)
      .expect(403);
  });
});
