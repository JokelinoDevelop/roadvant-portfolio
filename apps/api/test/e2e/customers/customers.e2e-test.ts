// oxlint-disable eslint/no-await-in-loop -- HTTP assertions intentionally exercise each tenant operation sequentially.
import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";

import type { Auth } from "@/auth/auth.config";
import { members } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { createMemberSession } from "../helpers/organization-member";
import { resetE2eState } from "../helpers/reset-state";

describe("customers HTTP contract", () => {
  let app: INestApplication;
  let cookie: string;
  let organizationId: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
    const organization = await createAdminOrganization(app, "customers");
    ({ ownerCookie: cookie, organizationId } = organization);
  });

  afterAll(async () => {
    await app.close();
  });

  const defaultBody = {
    name: "  Acme  ",
    email: "contact@acme.test",
    phone: " 555 ",
    notes: "Internal",
  };

  const create = (
    body: Record<string, string | null | undefined> = defaultBody
  ) =>
    request(app.getHttpServer())
      .post("/api/v1/customers")
      .set("Cookie", cookie)
      .send(body);

  it("creates, renames, clears optional fields and archives idempotently", async () => {
    const { body: customer } = await create().expect(201);

    expect(customer).toMatchObject({
      name: "Acme",

      phone: "555",
      archivedAt: null,
    });

    expect(customer).not.toHaveProperty("code");
    expect(customer.createdAt).toEqual(expect.any(String));

    await request(app.getHttpServer())
      .get(`/api/v1/customers/${customer.id}`)
      .set("Cookie", cookie)
      .expect(200);

    const updated = await request(app.getHttpServer())
      .patch(`/api/v1/customers/${customer.id}`)
      .set("Cookie", cookie)
      .send({ name: "Renamed", email: "", phone: null, notes: "  " })
      .expect(200);

    expect(updated.body).toMatchObject({
      name: "Renamed",

      email: null,
      phone: null,
      notes: null,
    });

    const first = await request(app.getHttpServer())
      .post(`/api/v1/customers/${customer.id}/archive`)
      .set("Cookie", cookie)
      .expect(200);

    const second = await request(app.getHttpServer())
      .post(`/api/v1/customers/${customer.id}/archive`)
      .set("Cookie", cookie)
      .expect(200);

    expect(second.body.archivedAt).toBe(first.body.archivedAt);

    const active = await request(app.getHttpServer())
      .get("/api/v1/customers")
      .set("Cookie", cookie)
      .expect(200);

    expect(active.body.data).toEqual([]);

    const archived = await request(app.getHttpServer())
      .get("/api/v1/customers?status=archived")
      .set("Cookie", cookie)
      .expect(200);

    expect(archived.body.data).toHaveLength(1);

    await request(app.getHttpServer())
      .patch(`/api/v1/customers/${customer.id}`)
      .set("Cookie", cookie)
      .send({ notes: "Archive profile" })
      .expect(200);
  });

  it("unarchives idempotently and returns the same customer to the active directory", async () => {
    const { body: customer } = await create().expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/customers/${customer.id}/archive`)
      .set("Cookie", cookie)
      .expect(200);

    const restored = await request(app.getHttpServer())
      .post(`/api/v1/customers/${customer.id}/unarchive`)
      .set("Cookie", cookie)
      .expect(200);

    expect(restored.body).toMatchObject({
      id: customer.id,

      name: customer.name,
      archivedAt: null,
    });

    const repeated = await request(app.getHttpServer())
      .post(`/api/v1/customers/${customer.id}/unarchive`)
      .set("Cookie", cookie)
      .expect(200);

    expect(repeated.body).toEqual(restored.body);

    const active = await request(app.getHttpServer())
      .get("/api/v1/customers")
      .set("Cookie", cookie)
      .expect(200);

    // A list row is the customer plus its record.
    expect(active.body.data).toEqual([expect.objectContaining(restored.body)]);

    const archived = await request(app.getHttpServer())
      .get("/api/v1/customers?status=archived")
      .set("Cookie", cookie)
      .expect(200);

    expect(archived.body.data).toEqual([]);
  });

  it.each([
    { name: " " },
    { name: "A", email: "invalid" },
    { name: "A", phone: "x".repeat(101) },
    { name: "A", notes: "x".repeat(5001) },
    { name: "A", id: randomUUID() },
    { name: "A", organizationId: randomUUID() },
    { name: "A", createdBy: randomUUID() },
  ])("rejects invalid/protected create %j", async (body) => {
    await create(body).expect(400);
  });

  it("lists each customer with its record and rejects an unknown order", async () => {
    await create().expect(201);

    const listed = await request(app.getHttpServer())
      .get("/api/v1/customers?sortBy=lastLoadAt&sort=desc")
      .set("Cookie", cookie)
      .expect(200);

    // A customer with no load yet: zero counts and no figures, not omitted fields.
    expect(listed.body.data).toStrictEqual([
      expect.objectContaining({
        name: "Acme",
        loadCount: 0,
        openLoads: 0,
        onTimePercent: null,
        lastLoadAt: null,
      }),
    ]);

    expect(listed.body.data[0]).not.toHaveProperty("onTimeStops");

    await request(app.getHttpServer())
      .get("/api/v1/customers?sortBy=revenue")
      .set("Cookie", cookie)
      .expect(400);
  });

  it("rejects empty updates and invalid pagination", async () => {
    const { body } = await create().expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/customers/${body.id}`)
      .set("Cookie", cookie)
      .send({})
      .expect(400);

    await request(app.getHttpServer())
      .get("/api/v1/customers?page=0&pageSize=101")
      .set("Cookie", cookie)
      .expect(400);
  });

  it("denies anonymous and no-active-organization access", async () => {
    await request(app.getHttpServer()).get("/api/v1/customers").expect(401);
    const regular = await signUpAsRegularUser(app);

    await request(app.getHttpServer())
      .get("/api/v1/customers")
      .set("Cookie", regular)
      .expect(403);
  });

  it.each(["nonmember", "no management permission"])(
    "denies customer reads and writes for %s with an active organization",
    async (reason) => {
      const { body: customer } = await create().expect(201);
      let permissionSpy: { mockRestore: () => void } | undefined;

      if (reason === "nonmember") {
        await db
          .delete(members)
          .where(
            and(
              eq(members.organizationId, customer.organizationId),
              eq(members.userId, customer.createdBy)
            )
          );
      } else {
        const authService = app.get<AuthService<Auth>>(AuthService);
        type PermissionResponse = Awaited<
          ReturnType<typeof authService.api.hasPermission>
        >;

        permissionSpy = vi
          .spyOn(authService.api, "hasPermission")
          .mockResolvedValue(
            // SAFETY: Match the permission endpoint's null-error unsuccessful result.
            { error: null, success: false } as PermissionResponse
          );
      }

      try {
        await request(app.getHttpServer())
          .get("/api/v1/customers")
          .set("Cookie", cookie)
          .expect(403);

        await request(app.getHttpServer())
          .get(`/api/v1/customers/${customer.id}`)
          .set("Cookie", cookie)
          .expect(403);

        await create().expect(403);

        await request(app.getHttpServer())
          .patch(`/api/v1/customers/${customer.id}`)
          .set("Cookie", cookie)
          .send({ name: "Forbidden" })
          .expect(403);

        await request(app.getHttpServer())
          .post(`/api/v1/customers/${customer.id}/archive`)
          .set("Cookie", cookie)
          .expect(403);

        await request(app.getHttpServer())
          .post(`/api/v1/customers/${customer.id}/unarchive`)
          .set("Cookie", cookie)
          .expect(403);
      } finally {
        permissionSpy?.mockRestore();
      }
    }
  );

  it("lets a dispatcher read customers but not change them", async () => {
    const { body: customer } = await create().expect(201);

    const dispatcher = await createMemberSession(
      app,
      organizationId,
      "dispatcher"
    );

    await request(app.getHttpServer())
      .get("/api/v1/customers")
      .set("Cookie", dispatcher.cookie)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/customers/${customer.id}`)
      .set("Cookie", dispatcher.cookie)
      .expect(200);

    await request(app.getHttpServer())
      .post("/api/v1/customers")
      .set("Cookie", dispatcher.cookie)
      .send(defaultBody)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/customers/${customer.id}`)
      .set("Cookie", dispatcher.cookie)
      .send({ name: "Forbidden" })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/customers/${customer.id}/archive`)
      .set("Cookie", dispatcher.cookie)
      .expect(403);
  });

  it("does not disclose another tenant through get, update, archive or unarchive", async () => {
    const { body } = await create().expect(201);
    const other = await createAdminOrganization(app, "other");
    cookie = other.ownerCookie;

    await request(app.getHttpServer())
      .post("/api/auth/organization/set-active")
      .set("Cookie", cookie)
      .send({ organizationId: other.organizationId })
      .expect(200);

    for (const id of [body.id, randomUUID()]) {
      await request(app.getHttpServer())
        .get(`/api/v1/customers/${id}`)
        .set("Cookie", cookie)
        .expect(404);

      await request(app.getHttpServer())
        .patch(`/api/v1/customers/${id}`)
        .set("Cookie", cookie)
        .send({ name: "Changed" })
        .expect(404);

      await request(app.getHttpServer())
        .post(`/api/v1/customers/${id}/archive`)
        .set("Cookie", cookie)
        .expect(404);

      await request(app.getHttpServer())
        .post(`/api/v1/customers/${id}/unarchive`)
        .set("Cookie", cookie)
        .expect(404);
    }
  });
});
