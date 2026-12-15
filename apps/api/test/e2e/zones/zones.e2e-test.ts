import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import { members, users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { signUpAsVerifiedUser } from "../helpers/auth-helper";
import { resetE2eState } from "../helpers/reset-state";

const YARD = { latitude: 33.734, longitude: -84.559 };

/** A ~200 m square around the yard, as a closed GeoJSON ring. */
const YARD_OUTLINE = {
  type: "Polygon",
  coordinates: [
    [
      [-84.5601, 33.7331],
      [-84.5579, 33.7331],
      [-84.5579, 33.7349],
      [-84.5601, 33.7349],
      [-84.5601, 33.7331],
    ],
  ],
};

describe("company zones HTTP contract", () => {
  let app: INestApplication;
  let ownerCookie: string;
  let organizationId: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);

    ({ ownerCookie, organizationId } = await createAdminOrganization(
      app,
      "zones"
    ));
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  type ZoneBody = {
    name: string;
    kind: string;
    area: unknown;
    center?: { latitude: number; longitude: number };
    notifyOnExit?: boolean;
  };

  const createZone = (cookie: string, body: ZoneBody) =>
    http().post("/api/v1/zones").set("Cookie", cookie).send(body);

  /** A signed-in member of `organization` with the plain member role. */
  async function memberCookie(email: string, organization = organizationId) {
    const cookie = await signUpAsVerifiedUser(app, email);

    const [user] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email));

    await db.insert(members).values({
      organizationId: organization,
      userId: user?.id ?? "",
      role: "dispatcher",
    });

    await http()
      .post("/api/auth/organization/set-active")
      .set("Cookie", cookie)
      .send({ organizationId: organization })
      .expect(200);

    return cookie;
  }

  it("creates circle and outline zones, lists them and archives one", async () => {
    const { body: circle } = await createZone(ownerCookie, {
      name: " Drop yard ",
      kind: "yard",
      area: { kind: "circle", radiusMeters: 400 },
      center: YARD,
      notifyOnExit: true,
    }).expect(201);

    expect(circle).toMatchObject({
      name: "Drop yard",
      kind: "yard",
      area: { kind: "circle", radiusMeters: 400 },
      center: YARD,
      notifyOnEnter: false,
      notifyOnExit: true,
      archivedAt: null,
    });

    // An outline without a center gets a point inside it.
    const { body: outline } = await createZone(ownerCookie, {
      name: "Restricted lot",
      kind: "restricted",
      area: { kind: "outline", outline: YARD_OUTLINE },
    }).expect(201);

    expect(outline.area).toStrictEqual({
      kind: "outline",
      outline: YARD_OUTLINE,
    });

    expect(outline.center.latitude).toBeCloseTo(33.734, 3);
    expect(outline.center.longitude).toBeCloseTo(-84.559, 3);

    await http()
      .post(`/api/v1/zones/${circle.id}/archive`)
      .set("Cookie", ownerCookie)
      .expect(200);

    const listed = await http()
      .get("/api/v1/zones")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(listed.body.data.map((zone: { id: string }) => zone.id)).toEqual([
      outline.id,
    ]);
  });

  it("rejects a circle without a center and an outline that crosses itself", async () => {
    await createZone(ownerCookie, {
      name: "No center",
      kind: "other",
      area: { kind: "circle", radiusMeters: 300 },
    }).expect(400);

    const bowTie = {
      type: "Polygon",
      coordinates: [
        [
          [-84.5601, 33.7331],
          [-84.5579, 33.7349],
          [-84.5579, 33.7331],
          [-84.5601, 33.7349],
          [-84.5601, 33.7331],
        ],
      ],
    };

    const crossed = await createZone(ownerCookie, {
      name: "Bow tie",
      kind: "other",
      area: { kind: "outline", outline: bowTie },
    }).expect(400);

    expect(crossed.body.message).toContain("crosses itself");
  });

  it("lets members read zones but not change them", async () => {
    const { body: zone } = await createZone(ownerCookie, {
      name: "Yard",
      kind: "yard",
      area: { kind: "circle", radiusMeters: 300 },
      center: YARD,
    }).expect(201);

    const cookie = await memberCookie("dispatcher@zones.test");

    await http().get("/api/v1/zones").set("Cookie", cookie).expect(200);

    await createZone(cookie, {
      name: "Mine",
      kind: "yard",
      area: { kind: "circle", radiusMeters: 300 },
      center: YARD,
    }).expect(403);

    await http()
      .patch(`/api/v1/zones/${zone.id}`)
      .set("Cookie", cookie)
      .send({ name: "Renamed" })
      .expect(403);

    await http()
      .delete(`/api/v1/zones/${zone.id}`)
      .set("Cookie", cookie)
      .expect(403);
  });

  it("deletes a zone for good, with no trucks listed inside an empty one", async () => {
    const { body: zone } = await createZone(ownerCookie, {
      name: "Yard",
      kind: "yard",
      area: { kind: "circle", radiusMeters: 300 },
      center: YARD,
    }).expect(201);

    expect(zone.trucksInside).toStrictEqual([]);

    await http()
      .delete(`/api/v1/zones/${zone.id}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    const listed = await http()
      .get("/api/v1/zones?includeArchived=true")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(listed.body.data).toStrictEqual([]);

    await http()
      .delete(`/api/v1/zones/${zone.id}`)
      .set("Cookie", ownerCookie)
      .expect(404);
  });

  it("keeps each organization's zones to itself", async () => {
    const { body: zone } = await createZone(ownerCookie, {
      name: "Our yard",
      kind: "yard",
      area: { kind: "circle", radiusMeters: 300 },
      center: YARD,
    }).expect(201);

    const other = await createAdminOrganization(app, "other-zones");

    await http()
      .post("/api/auth/organization/set-active")
      .set("Cookie", other.ownerCookie)
      .send({ organizationId: other.organizationId })
      .expect(200);

    const listed = await http()
      .get("/api/v1/zones")
      .set("Cookie", other.ownerCookie)
      .expect(200);

    expect(listed.body.data).toStrictEqual([]);

    await http()
      .patch(`/api/v1/zones/${zone.id}`)
      .set("Cookie", other.ownerCookie)
      .send({ name: "Taken" })
      .expect(404);

    await http()
      .post(`/api/v1/zones/${zone.id}/archive`)
      .set("Cookie", other.ownerCookie)
      .expect(404);

    await http()
      .delete(`/api/v1/zones/${zone.id}`)
      .set("Cookie", other.ownerCookie)
      .expect(404);
  });
});
