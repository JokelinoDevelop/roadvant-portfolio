// oxlint-disable eslint/no-await-in-loop -- HTTP assertions intentionally exercise each tenant operation sequentially.
import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";
import request from "supertest";
import { vi } from "vitest";

import type { Auth } from "@/auth/auth.config";

import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { createMemberSession } from "../helpers/organization-member";
import { resetE2eState } from "../helpers/reset-state";

describe("carriers HTTP contract", () => {
  let app: INestApplication;
  let cookie: string;
  let organizationId: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
    const organization = await createAdminOrganization(app, "carriers");
    cookie = organization.ownerCookie;
    ({ organizationId } = organization);
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  type CarrierBody = {
    name: string;
    mcNumber?: string;
    dotNumber?: string;
    detentionFreeMinutes?: number;
    detentionRateCents?: number;
  };

  const createCarrier = (body: CarrierBody) =>
    http().post("/api/v1/carriers").set("Cookie", cookie).send(body);

  async function switchToOtherOrganization() {
    const other = await createAdminOrganization(app, "other-carriers");
    cookie = other.ownerCookie;

    await http()
      .post("/api/auth/organization/set-active")
      .set("Cookie", cookie)
      .send({ organizationId: other.organizationId })
      .expect(200);
  }

  it("stores MC and DOT numbers normalized and rejects a duplicate within the organization", async () => {
    const { body: carrier } = await createCarrier({
      name: " Lone Star Freight ",
      mcNumber: "MC-0804512",
      dotNumber: "USDOT 2291847",
    }).expect(201);

    expect(carrier).toMatchObject({
      name: "Lone Star Freight",
      mcNumber: "804512",
      dotNumber: "2291847",
      status: "active",
      archivedAt: null,
    });

    const duplicate = await createCarrier({
      name: "Copycat",
      mcNumber: "mc 804512",
    }).expect(409);

    expect(duplicate.body.message).toContain("MC number");

    await createCarrier({ name: "Bad", dotNumber: "12a4" }).expect(400);

    // A number pasted as brokers write it finds the stored digits.
    const found = await http()
      .get("/api/v1/carriers?search=MC-0804512")
      .set("Cookie", cookie)
      .expect(200);

    expect(found.body.data.map((row: { id: string }) => row.id)).toEqual([
      carrier.id,
    ]);

    // Another organization may work with the same carrier.
    await switchToOtherOrganization();
    await createCarrier({ name: "Lone Star", mcNumber: "804512" }).expect(201);
  });

  it("blocks, archives and filters the directory by status and archive state", async () => {
    const { body: active } = await createCarrier({ name: "Active" }).expect(
      201
    );

    const { body: blocked } = await createCarrier({ name: "Blocked" }).expect(
      201
    );

    const { body: archived } = await createCarrier({ name: "Archived" }).expect(
      201
    );

    await http()
      .post(`/api/v1/carriers/${blocked.id}/block`)
      .set("Cookie", cookie)
      .expect(200)
      .expect(({ body }) => expect(body.status).toBe("blocked"));

    await http()
      .post(`/api/v1/carriers/${archived.id}/archive`)
      .set("Cookie", cookie)
      .expect(200);

    const names = async (query: string) => {
      const response = await http()
        .get(`/api/v1/carriers${query}`)
        .set("Cookie", cookie)
        .expect(200);

      return response.body.data.map((row: { name: string }) => row.name);
    };

    expect(await names("")).toEqual(["Active", "Blocked"]);
    expect(await names("?status=active")).toEqual(["Active"]);
    expect(await names("?archived=true")).toEqual(["Archived"]);

    await http()
      .post(`/api/v1/carriers/${blocked.id}/unblock`)
      .set("Cookie", cookie)
      .expect(200)
      .expect(({ body }) => expect(body.status).toBe("active"));

    expect(active.status).toBe("active");
  });

  it("keeps a carrier's drivers unique by email and lists archived ones only on request", async () => {
    const { body: carrier } = await createCarrier({ name: "Haulers" }).expect(
      201
    );

    const drivers = `/api/v1/carriers/${carrier.id}/drivers`;

    const { body: driver } = await http()
      .post(drivers)
      .set("Cookie", cookie)
      .send({ name: "Hector Ruiz", email: " Hector.Ruiz@Haulers.test " })
      .expect(201);

    expect(driver).toMatchObject({ email: "hector.ruiz@haulers.test" });

    await http()
      .post(drivers)
      .set("Cookie", cookie)
      .send({ name: "Hector again", email: "hector.ruiz@haulers.test" })
      .expect(409);

    await http()
      .post(`${drivers}/${driver.id}/archive`)
      .set("Cookie", cookie)
      .expect(200);

    const current = await http().get(drivers).set("Cookie", cookie).expect(200);
    expect(current.body.data).toEqual([]);

    const all = await http()
      .get(`${drivers}?includeArchived=true`)
      .set("Cookie", cookie)
      .expect(200);

    expect(all.body.data).toHaveLength(1);
  });

  it("does not disclose another organization's carriers or drivers", async () => {
    const { body: carrier } = await createCarrier({ name: "Mine" }).expect(201);

    const { body: driver } = await http()
      .post(`/api/v1/carriers/${carrier.id}/drivers`)
      .set("Cookie", cookie)
      .send({ name: "Driver", email: "driver@mine.test" })
      .expect(201);

    await switchToOtherOrganization();

    const listed = await http()
      .get("/api/v1/carriers")
      .set("Cookie", cookie)
      .expect(200);

    expect(listed.body.data).toEqual([]);

    for (const id of [carrier.id, randomUUID()]) {
      await http()
        .get(`/api/v1/carriers/${id}`)
        .set("Cookie", cookie)
        .expect(404);

      await http()
        .patch(`/api/v1/carriers/${id}`)
        .set("Cookie", cookie)
        .send({ name: "Taken over" })
        .expect(404);

      await http()
        .post(`/api/v1/carriers/${id}/block`)
        .set("Cookie", cookie)
        .expect(404);

      await http()
        .post(`/api/v1/carriers/${id}/archive`)
        .set("Cookie", cookie)
        .expect(404);

      await http()
        .get(`/api/v1/carriers/${id}/performance`)
        .set("Cookie", cookie)
        .expect(404);

      await http()
        .get(`/api/v1/carriers/${id}/drivers`)
        .set("Cookie", cookie)
        .expect(404);

      await http()
        .patch(`/api/v1/carriers/${id}/drivers/${driver.id}`)
        .set("Cookie", cookie)
        .send({ name: "Renamed" })
        .expect(404);
    }
  });

  it("requires the carrier permission for each operation", async () => {
    const { body: carrier } = await createCarrier({ name: "Guarded" }).expect(
      201
    );

    const authService = app.get<AuthService<Auth>>(AuthService);
    type PermissionResponse = Awaited<
      ReturnType<typeof authService.api.hasPermission>
    >;

    // A role that may read carriers but not change them.
    const permissionSpy = vi
      .spyOn(authService.api, "hasPermission")
      .mockImplementation((context) => {
        const requested = JSON.stringify(context?.body ?? {});
        const success = !/"create"|"update"|"archive"/u.test(requested);

        // SAFETY: Match the permission endpoint's null-error result shape.
        return Promise.resolve({ error: null, success } as PermissionResponse);
      });

    try {
      await http().get("/api/v1/carriers").set("Cookie", cookie).expect(200);

      await http()
        .get(`/api/v1/carriers/${carrier.id}`)
        .set("Cookie", cookie)
        .expect(200);

      await createCarrier({ name: "Denied" }).expect(403);

      await http()
        .patch(`/api/v1/carriers/${carrier.id}`)
        .set("Cookie", cookie)
        .send({ name: "Denied" })
        .expect(403);

      await http()
        .post(`/api/v1/carriers/${carrier.id}/block`)
        .set("Cookie", cookie)
        .expect(403);

      await http()
        .post(`/api/v1/carriers/${carrier.id}/archive`)
        .set("Cookie", cookie)
        .expect(403);

      await http()
        .post(`/api/v1/carriers/${carrier.id}/drivers`)
        .set("Cookie", cookie)
        .send({ name: "Denied", email: "denied@carrier.test" })
        .expect(403);
    } finally {
      permissionSpy.mockRestore();
    }

    await http().get("/api/v1/carriers").expect(401);
  });

  it("shows detention terms only to actors who may read rates", async () => {
    const { body: carrier } = await createCarrier({
      name: "Paid terms",
      detentionFreeMinutes: 120,
      detentionRateCents: 5000,
    }).expect(201);

    const path = `/api/v1/carriers/${carrier.id}`;

    const dispatcher = await createMemberSession(
      app,
      organizationId,
      "dispatcher"
    );

    const broker = await createMemberSession(app, organizationId, "broker");

    await http()
      .get(path)
      .set("Cookie", dispatcher.cookie)
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          detentionFreeMinutes: null,
          detentionRateCents: null,
        })
      );

    for (const viewer of [broker.cookie, cookie]) {
      await http()
        .get(path)
        .set("Cookie", viewer)
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            detentionFreeMinutes: 120,
            detentionRateCents: 5000,
          })
        );
    }
  });

  it("refuses a dispatcher's detention change but saves their contact edit", async () => {
    const { body: carrier } = await createCarrier({
      name: "Pay guarded",
      detentionRateCents: 15_000,
    }).expect(201);

    const path = `/api/v1/carriers/${carrier.id}`;

    const dispatcher = await createMemberSession(
      app,
      organizationId,
      "dispatcher"
    );

    await http()
      .patch(path)
      .set("Cookie", dispatcher.cookie)
      .send({ detentionRateCents: 20_000 })
      .expect(403);

    await http()
      .patch(path)
      .set("Cookie", dispatcher.cookie)
      .send({ contactPhone: "555-0100" })
      .expect(200);

    await http()
      .get(path)
      .set("Cookie", cookie)
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          detentionRateCents: 15_000,
          contactPhone: "555-0100",
        })
      );
  });
});
