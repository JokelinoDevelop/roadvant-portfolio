// oxlint-disable eslint/no-await-in-loop -- Each rate field is exercised in turn against the same delivery.
import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";
import type { Response } from "supertest";

import {
  deliveries,
  deliveryStops,
  members,
  users,
} from "@/core/database/schemas";
import { DeliveryQueriesService } from "@/deliveries/delivery/delivery-queries.service";
import type { DeliveryDetailResponseInput } from "@/deliveries/delivery/dto/delivery-read.dto";

import { db } from "../../../helpers/test-database";
import { createAdminOrganization } from "../../helpers/admin-organization";
import { createE2eApp } from "../../helpers/app-harness";
import { signUpAsRegularUser } from "../../helpers/auth-helper";
import { createE2eCustomer } from "../../helpers/customer";
import { stubMemberRole } from "../../helpers/member-role-stub";
import { createMemberSession } from "../../helpers/organization-member";
import { resetE2eState } from "../../helpers/reset-state";

function expectPublicDetail(body: DeliveryDetailResponseInput) {
  expect(body).not.toHaveProperty("eligibleActions");
  expect(body).not.toHaveProperty("capabilities");
  expect(body).not.toHaveProperty("canManageDelivery");
}

describe("delivery CRUD (e2e)", () => {
  let app: INestApplication;
  let customerId: string;
  let brokerCookie: string;
  let orgId: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
    const organization = await createAdminOrganization(app, "delivery-test");
    brokerCookie = organization.ownerCookie;
    const customer = await createE2eCustomer(app, brokerCookie);
    customerId = customer.id;
    orgId = organization.organizationId;
  });

  afterAll(async () => {
    await app.close();
  });

  it("rolls back a delivery write when response assembly fails", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({ customerId, loadNumber: "RESPONSE-ROLLBACK", notes: "Original" })
      .expect(201);

    const read = vi
      .spyOn(app.get(DeliveryQueriesService), "get")
      .mockRejectedValueOnce(new Error("projection unavailable"));

    try {
      await request(app.getHttpServer())
        .patch(`/api/v1/deliveries/${created.body.id}`)
        .set("Cookie", brokerCookie)
        .send({ notes: "Must roll back" })
        .expect(500);
    } finally {
      read.mockRestore();
    }

    const [saved] = await db
      .select()
      .from(deliveries)
      .where(eq(deliveries.id, created.body.id));

    expect(saved?.notes).toBe("Original");
  });

  it("creates a delivery that can be listed and read", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({ customerId, loadNumber: "  LOAD-42  ", notes: "First load" })
      .expect(201);

    expect(created.body).toMatchObject({
      organizationId: orgId,
      loadNumber: "LOAD-42",
      status: "draft",
    });

    expect(created.body.allowedActions).toEqual(
      expect.arrayContaining(["edit", "replace_stops", "cancel"])
    );

    expect(created.body).not.toHaveProperty("version");

    const listed = await request(app.getHttpServer())
      .get("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(listed.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: created.body.id, loadNumber: "LOAD-42" }),
      ])
    );

    expect(listed.body.data[0]).not.toHaveProperty("version");

    const detail = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(detail.body).toMatchObject({
      id: created.body.id,
      loadNumber: "LOAD-42",
    });

    expect(detail.body).not.toHaveProperty("version");
  });

  it("updates changed fields without a revision and preserves omitted fields", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: "LOAD-VERSION",
        notes: "Initial notes",
        customerReference: "Customer-42",
      })
      .expect(201);

    const changed = await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", brokerCookie)
      .send({ notes: "Updated" })
      .expect(200);

    expect(changed.body).toMatchObject({ notes: "Updated" });
    expect(changed.body).not.toHaveProperty("version");

    const latest = await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", brokerCookie)
      .send({ notes: "Latest notes" })
      .expect(200);

    expect(latest.body.notes).toBe("Latest notes");

    const reference = await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", brokerCookie)
      .send({ customerReference: "Customer-43" })
      .expect(200);

    expect(reference.body).toMatchObject({
      customerReference: "Customer-43",
      notes: "Latest notes",
    });

    await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", brokerCookie)
      .send({})
      .expect(400);
  });

  it("rejects a stale cancel action after another request cancels the delivery", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({ customerId, loadNumber: "LOAD-STALE-CANCEL" })
      .expect(201);

    const staleDetail = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(staleDetail.body.allowedActions).toContain("cancel");

    const cancelled = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${created.body.id}/cancel`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(cancelled.body.status).toBe("cancelled");

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${created.body.id}/cancel`)
      .set("Cookie", brokerCookie)
      .expect(409);

    const freshDetail = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(freshDetail.body.status).toBe("cancelled");
    expect(freshDetail.body.allowedActions).toStrictEqual([]);
    expect(freshDetail.body.updatedAt).toBe(cancelled.body.updatedAt);
  });

  it("leaves omitted patch fields unchanged and clears explicit nulls", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: "LOAD-PATCH-NULLS",
        notes: "Keep these notes",
        customerReference: "Customer-42",
      })
      .expect(201);

    const omitted = await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", brokerCookie)
      .send({ customerReference: "Customer-43" })
      .expect(200);

    expect(omitted.body).toMatchObject({
      customerReference: "Customer-43",
      notes: "Keep these notes",
    });

    expect(omitted.body).not.toHaveProperty("version");

    const cleared = await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", brokerCookie)
      .send({ notes: null })
      .expect(200);

    expect(cleared.body).toMatchObject({ notes: null });
    expect(cleared.body).not.toHaveProperty("version");
  });

  it("denies delivery access without organization membership", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({ customerId, loadNumber: "LOAD-PRIVATE" })
      .expect(201);

    const foreignCookie = await signUpAsRegularUser(
      app,
      `foreign-${Date.now()}@roadvant.test`
    );

    await request(app.getHttpServer())
      .get("/api/v1/deliveries")
      .set("Cookie", foreignCookie)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", foreignCookie)
      .expect(403);

    const secondOrganization = await createAdminOrganization(
      app,
      `delivery-other-${Date.now()}`
    );

    const otherMemberEmail = `other-org-${Date.now()}@roadvant.test`;
    const otherMemberCookie = await signUpAsRegularUser(app, otherMemberEmail);

    const [otherMember] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, otherMemberEmail));

    if (!otherMember) {
      throw new Error("Other organization member fixture was not created");
    }

    await db.insert(members).values({
      organizationId: secondOrganization.organizationId,
      role: "dispatcher",
      userId: otherMember.id,
    });

    const activated = await request(app.getHttpServer())
      .post("/api/auth/organization/set-active")
      .set("Cookie", otherMemberCookie)
      .send({ organizationId: secondOrganization.organizationId })
      .expect(200);

    const setCookie = activated.headers["set-cookie"];

    const scopedCookie = Array.isArray(setCookie)
      ? setCookie.map((cookie) => cookie.split(";", 1)[0]).join("; ")
      : otherMemberCookie;

    await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", scopedCookie)
      .expect(404);
  });

  it("limits allowed actions to what the member's role may do", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({ customerId, loadNumber: "LOAD-READ-ONLY" })
      .expect(201);

    const accounting = await createMemberSession(app, orgId, "accounting");

    const detail = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", accounting.cookie)
      .expect(200);

    expect(detail.body.allowedActions).toStrictEqual([]);

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${created.body.id}/cancel`)
      .set("Cookie", accounting.cookie)
      .expect(403);
  });

  it.each(["create", "get", "update"] as const)(
    "filters %s response actions after the real operation succeeds",
    async (operation) => {
      let existingId: string | undefined;

      if (operation !== "create") {
        const initial = await request(app.getHttpServer())
          .post("/api/v1/deliveries")
          .set("Cookie", brokerCookie)
          .send({
            customerId,
            loadNumber: `LOAD-FILTER-${operation}-${Date.now()}`,
          })
          .expect(201);

        existingId = initial.body.id;
      }

      const permissionSpy = stubMemberRole(app, orgId, { role: "accounting" });

      try {
        let result: Response;

        if (operation === "create") {
          result = await request(app.getHttpServer())
            .post("/api/v1/deliveries")
            .set("Cookie", brokerCookie)
            .send({
              customerId,
              loadNumber: `LOAD-FILTER-CREATE-${Date.now()}`,
            })
            .expect(201);
        } else if (operation === "get") {
          result = await request(app.getHttpServer())
            .get(`/api/v1/deliveries/${existingId}`)
            .set("Cookie", brokerCookie)
            .expect(200);
        } else {
          result = await request(app.getHttpServer())
            .patch(`/api/v1/deliveries/${existingId}`)
            .set("Cookie", brokerCookie)
            .send({ notes: "Updated while response permission is denied" })
            .expect(200);
        }

        expect(result.body.allowedActions).toStrictEqual([]);
        expectPublicDetail(result.body);
        expect(result.body.createdAt).toMatch(/^\d{4}-\d\d-\d\dT/u);

        if (operation === "create") {
          expect(result.body).toMatchObject({ status: "draft", notes: null });

          const [persisted] = await db
            .select()
            .from(deliveries)
            .where(eq(deliveries.id, result.body.id));

          expect(persisted).toMatchObject({ status: "draft" });
        } else if (operation === "get") {
          expect(result.body.id).toBe(existingId);
          expect(result.body.status).toBe("draft");
        } else {
          expect(result.body.notes).toBe(
            "Updated while response permission is denied"
          );

          const [persisted] = await db
            .select()
            .from(deliveries)
            .where(eq(deliveries.id, existingId ?? ""));

          expect(persisted?.notes).toBe(
            "Updated while response permission is denied"
          );
        }
      } finally {
        permissionSpy.mockRestore();
      }
    }
  );

  it.each(["cancel", "complete"] as const)(
    "does not persist %s when the detail permission lookup rejects",
    async (operation) => {
      const stops =
        operation === "complete"
          ? [
              { type: "pickup", timeZone: "UTC" },
              { type: "dropoff", timeZone: "UTC" },
            ]
          : undefined;

      const created = await request(app.getHttpServer())
        .post("/api/v1/deliveries")
        .set("Cookie", brokerCookie)
        .send({
          customerId,
          loadNumber: `LOAD-OUTAGE-${operation}-${Date.now()}`,
          stops,
        })
        .expect(201);

      if (operation === "complete") {
        await db
          .update(deliveries)
          .set({ status: "awaiting_driver" })
          .where(eq(deliveries.id, created.body.id));

        await db
          .update(deliveryStops)
          .set({ departedAt: new Date("2026-09-23T10:00:00.000Z") })
          .where(eq(deliveryStops.deliveryId, created.body.id));
      }

      const permissionSpy = stubMemberRole(
        app,
        orgId,
        new Error("authorization service unavailable")
      );

      const lifecycleBefore = await db
        .select()
        .from(deliveries)
        .where(eq(deliveries.id, created.body.id));

      try {
        const path = `/api/v1/deliveries/${created.body.id}/${operation}`;

        await request(app.getHttpServer())
          .post(path)
          .set("Cookie", brokerCookie)
          .expect(500);

        const lifecycleAfter = await db
          .select()
          .from(deliveries)
          .where(eq(deliveries.id, created.body.id));

        expect(lifecycleAfter).toStrictEqual(lifecycleBefore);
      } finally {
        permissionSpy.mockRestore();
      }

      const succeeded = await request(app.getHttpServer())
        .post(`/api/v1/deliveries/${created.body.id}/${operation}`)
        .set("Cookie", brokerCookie)
        .expect(200);

      expect(succeeded.body.allowedActions).toStrictEqual([]);
      expectPublicDetail(succeeded.body);
    }
  );

  it.each(["manager", "broker"] as const)(
    "keeps %s members able to manage delivery actions",
    async (role) => {
      const created = await request(app.getHttpServer())
        .post("/api/v1/deliveries")
        .set("Cookie", brokerCookie)
        .send({
          customerId,
          loadNumber: `LOAD-${role.toUpperCase()}-${Date.now()}`,
        })
        .expect(201);

      const member = await createMemberSession(app, orgId, role);

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/deliveries/${created.body.id}`)
        .set("Cookie", member.cookie)
        .expect(200);

      expect(detail.body.allowedActions).toEqual(
        expect.arrayContaining(["edit", "replace_stops", "cancel"])
      );
    }
  );

  describe("as a dispatcher", () => {
    let dispatcherCookie: string;
    let deliveryId: string;

    beforeEach(async () => {
      const created = await request(app.getHttpServer())
        .post("/api/v1/deliveries")
        .set("Cookie", brokerCookie)
        .send({ customerId, loadNumber: "LOAD-DISPATCH", rateCents: 250_000 })
        .expect(201);

      deliveryId = created.body.id;

      const dispatcher = await createMemberSession(app, orgId, "dispatcher");
      dispatcherCookie = dispatcher.cookie;
    });

    it("cannot create or cancel a delivery", async () => {
      await request(app.getHttpServer())
        .post("/api/v1/deliveries")
        .set("Cookie", dispatcherCookie)
        .send({ customerId, loadNumber: "LOAD-DISPATCH-NEW" })
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/v1/deliveries/${deliveryId}/cancel`)
        .set("Cookie", dispatcherCookie)
        .expect(403);
    });

    it("can update a delivery but not send rates with it", async () => {
      const updated = await request(app.getHttpServer())
        .patch(`/api/v1/deliveries/${deliveryId}`)
        .set("Cookie", dispatcherCookie)
        .send({ notes: "Dock 4" })
        .expect(200);

      expect(updated.body.notes).toBe("Dock 4");

      for (const rates of [{ rateCents: 1 }, { carrierRateCents: 1 }]) {
        const refused = await request(app.getHttpServer())
          .patch(`/api/v1/deliveries/${deliveryId}`)
          .set("Cookie", dispatcherCookie)
          .send(rates)
          .expect(403);

        expect(refused.body.message).toBe("Your role cannot change rates");
      }

      const [saved] = await db
        .select({ rateCents: deliveries.rateCents })
        .from(deliveries)
        .where(eq(deliveries.id, deliveryId));

      expect(saved?.rateCents).toBe(250_000);
    });

    it("sees the customer rate but no carrier pay, and cannot cancel from the response", async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/deliveries/${deliveryId}`)
        .set("Cookie", brokerCookie)
        .send({ carrierRateCents: 210_000 })
        .expect(200);

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/deliveries/${deliveryId}`)
        .set("Cookie", dispatcherCookie)
        .expect(200);

      expect(detail.body).toMatchObject({
        rateCents: 250_000,
        carrierRateCents: null,
        marginCents: null,
      });

      expect(detail.body.allowedActions).toContain("edit");
      expect(detail.body.allowedActions).not.toContain("cancel");

      const list = await request(app.getHttpServer())
        .get("/api/v1/deliveries")
        .set("Cookie", dispatcherCookie)
        .expect(200);

      expect(list.body.data[0]).toMatchObject({
        carrierRateCents: null,
        marginCents: null,
      });
    });
  });

  it("lets accounting read a delivery's rates but not change the delivery", async () => {
    // The margin subtracts carrier pay only from a load a carrier moves.
    const carrier = await request(app.getHttpServer())
      .post("/api/v1/carriers")
      .set("Cookie", brokerCookie)
      .send({ name: "Accounting carrier" })
      .expect(201);

    const created = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: "LOAD-ACCOUNTING",
        carrierId: carrier.body.id,
        rateCents: 250_000,
        carrierRateCents: 210_000,
      })
      .expect(201);

    const accounting = await createMemberSession(app, orgId, "accounting");

    const detail = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", accounting.cookie)
      .expect(200);

    expect(detail.body).toMatchObject({
      carrierRateCents: 210_000,
      marginCents: 40_000,
    });

    await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", accounting.cookie)
      .send({ notes: "Not mine to change" })
      .expect(403);
  });

  it("rejects duplicate load numbers within the organization", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({ customerId, loadNumber: "LOAD-DUP" })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({ customerId, loadNumber: " LOAD-DUP " })
      .expect(409);
  });
});
