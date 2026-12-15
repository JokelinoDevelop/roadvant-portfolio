import type { INestApplication } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";
import request from "supertest";
import { vi } from "vitest";

import type { Auth } from "@/auth/auth.config";

import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { resetE2eState } from "../helpers/reset-state";

describe("roster drivers HTTP contract", () => {
  let app: INestApplication;
  let cookie: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
    const organization = await createAdminOrganization(app, "roster");
    cookie = organization.ownerCookie;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  const call = (method: "get" | "patch" | "post", url: string) =>
    http()[method](url);

  type RosterDriverBody = {
    name: string;
    email: string;
    phone?: string;
    truckNumber?: string;
    trailerNumber?: string;
  };

  const createRosterDriver = (body: RosterDriverBody) =>
    http().post("/api/v1/roster-drivers").set("Cookie", cookie).send(body);

  async function names(query = "") {
    const response = await http()
      .get(`/api/v1/roster-drivers${query}`)
      .set("Cookie", cookie)
      .expect(200);

    return response.body.data.map((row: { name: string }) => row.name);
  }

  it("creates, edits and archives a driver, keeping one entry per email", async () => {
    const { body: driver } = await createRosterDriver({
      name: " Maya Patel ",
      email: "Maya.Patel@Fleet.test",
      truckNumber: " T-112 ",
      trailerNumber: "",
    }).expect(201);

    expect(driver).toMatchObject({
      name: "Maya Patel",
      email: "maya.patel@fleet.test",
      truckNumber: "T-112",
      trailerNumber: null,
      archivedAt: null,
      availability: { status: "free", delivery: null, lastLocationAt: null },
    });

    await createRosterDriver({
      name: "Copy",
      email: "MAYA.PATEL@fleet.test",
    }).expect(409);

    await createRosterDriver({ name: "Bad", email: "not-an-email" }).expect(
      400
    );

    await http()
      .patch(`/api/v1/roster-drivers/${driver.id}`)
      .set("Cookie", cookie)
      .send({ phone: "+1 214 555 0131", truckNumber: null })
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          phone: "+1 214 555 0131",
          truckNumber: null,
        })
      );

    await http()
      .post(`/api/v1/roster-drivers/${driver.id}/archive`)
      .set("Cookie", cookie)
      .expect(200)
      .expect(({ body }) => expect(body.archivedAt).not.toBeNull());

    await expect(names()).resolves.toEqual([]);
    await expect(names("?archived=true")).resolves.toEqual(["Maya Patel"]);

    // Archived entries keep their email: unarchive instead of re-adding.
    await createRosterDriver({
      name: "Maya again",
      email: "maya.patel@fleet.test",
    }).expect(409);

    await http()
      .post(`/api/v1/roster-drivers/${driver.id}/unarchive`)
      .set("Cookie", cookie)
      .expect(200);

    await expect(names("?search=t-112")).resolves.toEqual([]);
    await expect(names("?search=maya")).resolves.toEqual(["Maya Patel"]);
  });

  it("does not disclose another organization's drivers", async () => {
    const { body: driver } = await createRosterDriver({
      name: "Private",
      email: "private@fleet.test",
    }).expect(201);

    const other = await createAdminOrganization(app, "other-roster");

    await http()
      .post("/api/auth/organization/set-active")
      .set("Cookie", other.ownerCookie)
      .send({ organizationId: other.organizationId })
      .expect(200);

    cookie = other.ownerCookie;

    await expect(names()).resolves.toEqual([]);

    for (const [method, path] of [
      ["get", ""],
      ["get", "/performance"],
      ["patch", ""],
      ["post", "/archive"],
      ["post", "/unarchive"],
    ] as const) {
      const url = `/api/v1/roster-drivers/${driver.id}${path}`;

      // oxlint-disable-next-line eslint/no-await-in-loop -- Each operation is asserted in turn.
      await call(method, url)
        .set("Cookie", cookie)
        .send(method === "patch" ? { name: "Taken over" } : undefined)
        .expect(404);
    }

    // Another organization may keep the same person on its roster.
    await createRosterDriver({
      name: "Private",
      email: "private@fleet.test",
    }).expect(201);
  });

  it("saves a home base within the organization only", async () => {
    const homeBase = {
      street: "",
      city: " Columbus ",
      region: "OH",
      postalCode: "43215",
      country: "US",
    };

    const { body: driver } = await http()
      .post("/api/v1/roster-drivers")
      .set("Cookie", cookie)
      .send({ name: "Based", email: "based@fleet.test", homeBase })
      .expect(201);

    expect(driver.homeBase).toStrictEqual({
      street: null,
      city: "Columbus",
      region: "OH",
      postalCode: "43215",
      country: "US",
      geocodeStatus: "pending",
      latitude: null,
      longitude: null,
    });

    // The list carries the town only, and null for a driver without one.
    await http()
      .post("/api/v1/roster-drivers")
      .set("Cookie", cookie)
      .send({ name: "Unbased", email: "unbased@fleet.test" })
      .expect(201);

    const { body: listed } = await http()
      .get("/api/v1/roster-drivers")
      .set("Cookie", cookie)
      .expect(200);

    expect(
      listed.data.map((item: { name: string; homeBase: unknown }) => [
        item.name,
        item.homeBase,
      ])
    ).toStrictEqual([
      ["Based", { city: "Columbus", region: "OH" }],
      ["Unbased", null],
    ]);

    // A driver who has run nothing has a record of zero and no rate yet.
    expect(listed.data[0]).toMatchObject({
      completedLoads: 0,
      onTimePercent: null,
    });

    // Ordering by a figure is accepted; an unknown one is refused.
    await http()
      .get("/api/v1/roster-drivers?sortBy=onTimePercent&sort=desc")
      .set("Cookie", cookie)
      .expect(200);

    await http()
      .get("/api/v1/roster-drivers?sortBy=phone")
      .set("Cookie", cookie)
      .expect(400);

    // City, region and country come together.
    await http()
      .patch(`/api/v1/roster-drivers/${driver.id}`)
      .set("Cookie", cookie)
      .send({ homeBase: { city: "Dayton", country: "US" } })
      .expect(400);

    const ownerCookie = cookie;
    const other = await createAdminOrganization(app, "other-home");

    await http()
      .post("/api/auth/organization/set-active")
      .set("Cookie", other.ownerCookie)
      .send({ organizationId: other.organizationId })
      .expect(200);

    await http()
      .patch(`/api/v1/roster-drivers/${driver.id}`)
      .set("Cookie", other.ownerCookie)
      .send({ homeBase: { ...homeBase, city: "Taken" } })
      .expect(404);

    await http()
      .get(`/api/v1/roster-drivers/${driver.id}`)
      .set("Cookie", ownerCookie)
      .expect(200)
      .expect(({ body }) => expect(body.homeBase.city).toBe("Columbus"));
  });

  it("requires the roster driver permission for each operation", async () => {
    const { body: driver } = await createRosterDriver({
      name: "Guarded",
      email: "guarded@fleet.test",
    }).expect(201);

    const authService = app.get<AuthService<Auth>>(AuthService);
    type PermissionResponse = Awaited<
      ReturnType<typeof authService.api.hasPermission>
    >;

    // A role that may read the roster but not change it.
    const permissionSpy = vi
      .spyOn(authService.api, "hasPermission")
      .mockImplementation((context) => {
        const requested = JSON.stringify(context?.body ?? {});
        const success = !/"create"|"update"|"archive"/u.test(requested);

        // SAFETY: Match the permission endpoint's null-error result shape.
        return Promise.resolve({ error: null, success } as PermissionResponse);
      });

    try {
      await http()
        .get("/api/v1/roster-drivers")
        .set("Cookie", cookie)
        .expect(200);

      await http()
        .get(`/api/v1/roster-drivers/${driver.id}/performance`)
        .set("Cookie", cookie)
        .expect(200)
        .expect(({ body }) =>
          expect(body.loads).toEqual({
            total: 0,
            completed: 0,
            last30Days: 0,
            lastLoadAt: null,
          })
        );

      await createRosterDriver({
        name: "Denied",
        email: "denied@fleet.test",
      }).expect(403);

      await http()
        .patch(`/api/v1/roster-drivers/${driver.id}`)
        .set("Cookie", cookie)
        .send({ name: "Denied" })
        .expect(403);

      await http()
        .post(`/api/v1/roster-drivers/${driver.id}/archive`)
        .set("Cookie", cookie)
        .expect(403);
    } finally {
      permissionSpy.mockRestore();
    }

    await http().get("/api/v1/roster-drivers").expect(401);
  });
});
