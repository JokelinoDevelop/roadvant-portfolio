import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";
import request from "supertest";
import { vi } from "vitest";

import type { Auth } from "@/auth/auth.config";
import {
  deliveries,
  deliveryAccessorials,
  deliveryStops,
} from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { createE2eCustomer } from "../helpers/customer";
import { createMemberSession } from "../helpers/organization-member";
import { resetE2eState } from "../helpers/reset-state";

const DETENTION = {
  kind: "detention",
  minutes: 90,
  rateCents: 6000,
  freeMinutes: 120,
  roundingMinutes: 15,
  ruleSource: "organization",
  waitStartedAt: new Date("2026-11-03T14:00:00Z"),
  waitEndedAt: new Date("2026-11-03T17:30:00Z"),
  currency: "USD",
} as const;

describe("customer performance HTTP contract", () => {
  let app: INestApplication;
  let cookie: string;
  let organizationId: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);

    ({ ownerCookie: cookie, organizationId } = await createAdminOrganization(
      app,
      "customer-performance"
    ));
  });

  afterAll(async () => {
    await app.close();
  });

  const getPerformance = (customerId: string, query = "") =>
    request(app.getHttpServer())
      .get(`/api/v1/customers/${customerId}/performance${query}`)
      .set("Cookie", cookie);

  /** A delivery of the customer in `status`, with one drop-off stop. */
  async function insertDelivery(
    customer: { id: string; createdBy: string },
    loadNumber: string,
    status: "completed" | "active" | "cancelled"
  ) {
    const [delivery] = await db
      .insert(deliveries)
      .values({
        organizationId,
        customerId: customer.id,
        createdBy: customer.createdBy,
        loadNumber,
        status,
        // Only completed loads' rates count as revenue.
        rateCents: status === "completed" ? 125_000 : 80_000,
        completedAt:
          status === "completed" ? new Date("2026-11-03T18:00:00Z") : undefined,
      })
      .returning();

    const [stop] = await db
      .insert(deliveryStops)
      .values({
        deliveryId: delivery?.id ?? "",
        position: 0,
        type: "dropoff",
        timeZone: "America/Chicago",
        appointmentEnd: new Date("2026-11-03T15:00:00Z"),
        arrivedAt: new Date("2026-11-03T14:00:00Z"),
        departedAt: new Date("2026-11-03T17:30:00Z"),
      })
      .returning();

    if (!delivery || !stop) {
      throw new Error("Missing delivery fixture");
    }

    return { deliveryId: delivery.id, stopId: stop.id };
  }

  it("reports the customer's loads, revenue, drop-off timing and the detention charged to it", async () => {
    const customer = await createE2eCustomer(app, cookie);
    const otherCustomer = await createE2eCustomer(app, cookie, "Other");
    const completed = await insertDelivery(customer, "PERF-1", "completed");
    const active = await insertDelivery(customer, "PERF-2", "active");
    const cancelled = await insertDelivery(customer, "PERF-3", "cancelled");

    const elsewhere = await insertDelivery(
      otherCustomer,
      "PERF-4",
      "completed"
    );

    await db.insert(deliveryAccessorials).values([
      { ...DETENTION, organizationId, ...completed, amountCents: 9000 },
      // A waived charge is not owed.
      {
        ...DETENTION,
        organizationId,
        ...active,
        amountCents: 3000,
        status: "waived",
        decidedAt: new Date("2026-11-04T09:00:00Z"),
      },
      // Another customer's detention is not this customer's.
      { ...DETENTION, organizationId, ...elsewhere, amountCents: 4500 },
      // Detention on a cancelled load is not owed.
      { ...DETENTION, organizationId, ...cancelled, amountCents: 1500 },
    ]);

    const { body } = await getPerformance(customer.id).expect(200);

    expect(body).toStrictEqual({
      range: null,
      loads: {
        total: 2,
        completed: 1,
        lastLoadAt: expect.any(String),
      },
      revenue: [{ currency: "USD", loads: 1, amountCents: 125_000 }],
      pickup: { onTimePercent: null, averageDwellMinutes: null },
      dropoff: { onTimePercent: 100, averageDwellMinutes: 210 },
      detention: [{ currency: "USD", count: 1, amountCents: 9000 }],
    });
  });

  it("leaves revenue out for a role that cannot read rates", async () => {
    const customer = await createE2eCustomer(app, cookie);
    await insertDelivery(customer, "PERF-DISPATCH", "completed");

    const dispatcher = await createMemberSession(
      app,
      organizationId,
      "dispatcher"
    );

    const { body } = await request(app.getHttpServer())
      .get(`/api/v1/customers/${customer.id}/performance`)
      .set("Cookie", dispatcher.cookie)
      .expect(200);

    expect(body.revenue).toStrictEqual([]);
    expect(body.loads).toMatchObject({ total: 1, completed: 1 });
  });

  it("reports a date range on the organization's calendar and rejects an incomplete or reversed one", async () => {
    const customer = await createE2eCustomer(app, cookie);

    const { body } = await getPerformance(
      customer.id,
      "?from=2026-11-01&to=2026-11-30"
    ).expect(200);

    expect(body.range).toStrictEqual({
      from: "2026-11-01",
      to: "2026-11-30",
      timeZone: "America/Chicago",
    });

    await getPerformance(customer.id, "?from=2026-11-01").expect(400);

    await getPerformance(customer.id, "?from=2026-11-02&to=2026-11-01").expect(
      400
    );

    await getPerformance(customer.id, "?from=2025-01-01&to=2026-11-01").expect(
      400
    );
  });

  it("does not disclose another organization's customer, and rejects a malformed id", async () => {
    const customer = await createE2eCustomer(app, cookie);
    const other = await createAdminOrganization(app, "other-performance");
    cookie = other.ownerCookie;

    await request(app.getHttpServer())
      .post("/api/auth/organization/set-active")
      .set("Cookie", cookie)
      .send({ organizationId: other.organizationId })
      .expect(200);

    await getPerformance(customer.id).expect(404);
    await getPerformance(randomUUID()).expect(404);
    await getPerformance("not-a-uuid").expect(400);
  });

  it("requires the role that manages deliveries, as the rest of the customer directory does", async () => {
    const customer = await createE2eCustomer(app, cookie);
    const authService = app.get<AuthService<Auth>>(AuthService);
    type PermissionResponse = Awaited<
      ReturnType<typeof authService.api.hasPermission>
    >;

    const permissionSpy = vi
      .spyOn(authService.api, "hasPermission")
      .mockResolvedValue(
        // SAFETY: Match the permission endpoint's null-error unsuccessful result.
        { error: null, success: false } as PermissionResponse
      );

    try {
      await getPerformance(customer.id).expect(403);
    } finally {
      permissionSpy.mockRestore();
    }
  });
});
