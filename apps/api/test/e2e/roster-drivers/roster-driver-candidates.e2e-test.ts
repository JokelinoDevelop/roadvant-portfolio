import { AuthService } from "@thallesp/nestjs-better-auth";
import { eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";
import { z } from "zod";

import type { Auth } from "@/auth/auth.config";
import { rosterDrivers } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createDeliveriesHarness } from "../helpers/deliveries-harness";

const COLUMBUS = { latitude: 39.9612, longitude: -82.9988 };

const candidatesSchema = z.object({
  pickup: z.unknown(),
  data: z.array(
    z
      .object({
        name: z.string(),
        origin: z.object({ kind: z.string() }).loose(),
        distanceMeters: z.number().nullable(),
        driveSource: z.string().nullable(),
        feasibility: z.string(),
      })
      .loose()
  ),
});

describe("roster driver candidates HTTP contract", () => {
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

  const candidates = (
    query: Record<string, string | number>,
    cookie = harness.brokerCookie
  ) =>
    http()
      .get("/api/v1/roster-drivers/candidates")
      .query(query)
      .set("Cookie", cookie);

  async function createRosterDriver(name: string, email: string) {
    const response = await http()
      .post("/api/v1/roster-drivers")
      .set("Cookie", harness.brokerCookie)
      .send({ name, email })
      .expect(201);

    return z.object({ id: z.uuid() }).parse(response.body).id;
  }

  it("ranks current drivers for a pickup point and leaves archived ones out", async () => {
    const based = await createRosterDriver(
      "Based in Dayton",
      "based@fleet.test"
    );

    await createRosterDriver("Nowhere", "nowhere@fleet.test");

    const archived = await createRosterDriver(
      "Archived",
      "archived@fleet.test"
    );

    await db
      .update(rosterDrivers)
      .set({
        homeCity: "Dayton",
        homeRegion: "OH",
        homeCountry: "US",
        homeLatitude: 39.7589,
        homeLongitude: -84.1916,
        homeGeocodeStatus: "resolved",
      })
      .where(eq(rosterDrivers.id, based));

    await http()
      .post(`/api/v1/roster-drivers/${archived}/archive`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    const response = await candidates({
      ...COLUMBUS,
      windowStart: new Date(Date.now() + 3_600_000).toISOString(),
      windowEnd: new Date(Date.now() + 4 * 3_600_000).toISOString(),
    }).expect(200);

    const body = candidatesSchema.parse(response.body);

    expect(body.data).toMatchObject([
      {
        name: "Based in Dayton",
        origin: { kind: "home_base", city: "Dayton" },
        driveSource: "estimated",
        feasibility: "makes_it",
      },
      { name: "Nowhere", origin: { kind: "unknown" }, distanceMeters: null },
    ]);

    // A load not yet located is listed, not ranked.
    const { id: deliveryId } = await harness.createDelivery("CAND-1");

    const forDelivery = await candidates({ deliveryId }).expect(200);

    expect(forDelivery.body.pickup).toBeNull();
    expect(forDelivery.body.data).toHaveLength(2);
  });

  it("serves where current drivers are and routes positions before a driver id", async () => {
    const based = await createRosterDriver(
      "Based in Dayton",
      "based@fleet.test"
    );

    await createRosterDriver("Nowhere", "nowhere@fleet.test");

    await db
      .update(rosterDrivers)
      .set({
        homeCity: "Dayton",
        homeRegion: "OH",
        homeCountry: "US",
        homeLatitude: 39.7589,
        homeLongitude: -84.1916,
        homeGeocodeStatus: "resolved",
      })
      .where(eq(rosterDrivers.id, based));

    const response = await http()
      .get("/api/v1/roster-drivers/positions")
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(response.body.data).toMatchObject([
      {
        name: "Based in Dayton",
        availability: { status: "free" },
        position: { kind: "home_base", city: "Dayton", latitude: 39.7589 },
      },
      { name: "Nowhere", position: null },
    ]);

    await http().get("/api/v1/roster-drivers/positions").expect(401);
  });

  it("rejects a pickup given both ways or half given", async () => {
    const { id: deliveryId } = await harness.createDelivery("CAND-2");

    await candidates({}).expect(400);
    await candidates({ latitude: COLUMBUS.latitude }).expect(400);
    await candidates({ deliveryId, ...COLUMBUS }).expect(400);

    await candidates({
      ...COLUMBUS,
      windowStart: "2026-11-17T16:00:00.000Z",
      windowEnd: "2026-11-17T15:00:00.000Z",
    }).expect(400);
  });

  it("hides another organization's delivery", async () => {
    const { id: deliveryId } = await harness.createDelivery("CAND-3");

    const other = await createAdminOrganization(
      harness.app,
      "other-candidates"
    );

    await http()
      .post("/api/auth/organization/set-active")
      .set("Cookie", other.ownerCookie)
      .send({ organizationId: other.organizationId })
      .expect(200);

    await candidates({ deliveryId }, other.ownerCookie).expect(404);
  });

  it("requires reading both the roster and deliveries", async () => {
    const authService = harness.app.get<AuthService<Auth>>(AuthService);
    type PermissionResponse = Awaited<
      ReturnType<typeof authService.api.hasPermission>
    >;

    for (const denied of ["rosterDriver", "delivery"]) {
      const permissionSpy = vi
        .spyOn(authService.api, "hasPermission")
        .mockImplementation((context) => {
          const requested = JSON.stringify(context?.body ?? {});

          // SAFETY: Match the permission endpoint's null-error result shape.
          return Promise.resolve({
            error: null,
            success: !requested.includes(`"${denied}"`),
          } as PermissionResponse);
        });

      try {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Each missing permission is asserted in turn.
        await candidates({ ...COLUMBUS }).expect(403);
      } finally {
        permissionSpy.mockRestore();
      }
    }

    await http()
      .get("/api/v1/roster-drivers/candidates")
      .query(COLUMBUS)
      .expect(401);
  });
});
