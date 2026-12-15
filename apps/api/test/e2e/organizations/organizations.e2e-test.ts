import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import {
  deliveries,
  members,
  organizations,
  users,
} from "@/core/database/schemas";
import { ObjectStorage } from "@/core/storage/object-storage";
import { OrganizationDeletionService } from "@/organizations/deletion/organization-deletion.service";

import { FakeObjectStorage } from "../../helpers/fake-object-storage";
import { db } from "../../helpers/test-database";
import { TEST_ADMIN_EMAIL } from "../../helpers/test-environment";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { createE2eCustomer } from "../helpers/customer";
import { createMemberSession } from "../helpers/organization-member";
import { resetE2eState } from "../helpers/reset-state";

describe("organization routes (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    // Erasure lists and deletes stored files; keep them in memory.
    app = await createE2eApp((builder) => {
      builder.overrideProvider(ObjectStorage).useValue(new FakeObjectStorage());
    });
  });

  beforeEach(async () => {
    await resetE2eState(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it("transfers ownership without leaving two owners", async () => {
    const { organizationId, ownerCookie, adminId } =
      await createAdminOrganization(app, "owner-transfer");

    await signUpAsRegularUser(app, "next-owner@roadvant.test");

    const [nextOwner] = await db
      .select()
      .from(users)
      .where(eq(users.email, "next-owner@roadvant.test"));

    if (!nextOwner) {
      throw new Error("New owner fixture missing");
    }

    await db
      .insert(members)
      .values({ organizationId, userId: nextOwner.id, role: "dispatcher" });

    const response = await request(app.getHttpServer())
      .patch(`/api/v1/organizations/${organizationId}`)
      .set("Cookie", ownerCookie)
      .send({ userId: nextOwner.id })
      .expect(200);

    expect(response.body.owner.id).toBe(nextOwner.id);

    const saved = await db
      .select({ userId: members.userId, role: members.role })
      .from(members)
      .where(eq(members.organizationId, organizationId));

    expect(saved).toEqual(
      expect.arrayContaining([
        { userId: adminId, role: "manager" },
        { userId: nextOwner.id, role: "owner" },
      ])
    );

    expect(saved.filter(({ role }) => role === "owner")).toHaveLength(1);
  });

  it("rolls back the organization and previous owner when the new membership cannot be created", async () => {
    const { organizationId, ownerCookie, adminId } =
      await createAdminOrganization(app, "owner-transfer-rollback");

    await request(app.getHttpServer())
      .patch(`/api/v1/organizations/${organizationId}`)
      .set("Cookie", ownerCookie)
      .send({
        name: "Must roll back",
        userId: "11111111-1111-4111-8111-111111111111",
      })
      .expect(500);

    const [organization] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, organizationId));

    const saved = await db
      .select({ userId: members.userId, role: members.role })
      .from(members)
      .where(eq(members.organizationId, organizationId));

    expect(organization?.name).toBe("Test Organization");
    expect(saved).toEqual([{ userId: adminId, role: "owner" }]);
  });

  it("creates, lists, and updates an organization", async () => {
    const { organizationId, ownerCookie } = await createAdminOrganization(
      app,
      "organization-route-test"
    );

    const listed = await request(app.getHttpServer())
      .get("/api/v1/organizations")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(listed.body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: organizationId })])
    );

    const updated = await request(app.getHttpServer())
      .patch(`/api/v1/organizations/${organizationId}`)
      .set("Cookie", ownerCookie)
      .send({ name: "Renamed Organization" })
      .expect(200);

    expect(updated.body).toMatchObject({
      id: organizationId,
      name: "Renamed Organization",
    });
  });

  it("shows each organization's members, deliveries and activity", async () => {
    const { organizationId, ownerCookie } = await createAdminOrganization(
      app,
      "organization-activity"
    );

    await createMemberSession(
      app,
      organizationId,
      "dispatcher",
      "aaron@roadvant.test"
    );

    const customer = await createE2eCustomer(app, ownerCookie);
    const draft = await createDelivery(app, ownerCookie, customer.id, "D-1");
    const waiting = await createDelivery(app, ownerCookie, customer.id, "D-2");

    await db
      .update(deliveries)
      .set({ status: "draft" })
      .where(eq(deliveries.id, draft.id));

    await db
      .update(deliveries)
      .set({ status: "awaiting_driver" })
      .where(eq(deliveries.id, waiting.id));

    const listed = await request(app.getHttpServer())
      .get("/api/v1/organizations")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(listed.body.data).toEqual([
      expect.objectContaining({
        activeDeliveryCount: 1,
        deletionScheduledFor: null,
        id: organizationId,
        lastActiveAt: expect.any(String),
        memberCount: 2,
      }),
    ]);

    const detail = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${organizationId}/overview`)
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(detail.body).toMatchObject({
      activeDeliveryCount: 1,
      customerCount: 1,
      id: organizationId,
      memberCount: 2,
      timeZone: expect.any(String),
    });

    // The owner leads, though "aaron" sorts first by name.
    expect(
      detail.body.members.map((member: { email: string; role: string }) => [
        member.email,
        member.role,
      ])
    ).toEqual([
      [TEST_ADMIN_EMAIL, "owner"],
      ["aaron@roadvant.test", "dispatcher"],
    ]);
  });

  it("lists only the organizations scheduled for deletion on the Deleting tab", async () => {
    const kept = await createAdminOrganization(app, "kept-organization");
    const leaving = await createAdminOrganization(app, "leaving-organization");
    const deletionScheduledFor = new Date("2026-12-27T12:00:00.000Z");

    await db
      .update(organizations)
      .set({ deletionRequestedAt: new Date(), deletionScheduledFor })
      .where(eq(organizations.id, leaving.organizationId));

    const response = await request(app.getHttpServer())
      .get("/api/v1/organizations?deleting=true")
      .set("Cookie", kept.ownerCookie)
      .expect(200);

    expect(response.body.data).toEqual([
      expect.objectContaining({
        deletionScheduledFor: deletionScheduledFor.toISOString(),
        id: leaving.organizationId,
      }),
    ]);
  });

  it("lists organizations being deleted after the others, whatever the order", async () => {
    const leaving = await createAdminOrganization(app, "leaving-first");
    const kept = await createAdminOrganization(app, "kept-second");

    await db
      .update(organizations)
      .set({
        deletionRequestedAt: new Date(),
        deletionScheduledFor: new Date("2026-12-27T12:00:00.000Z"),
      })
      .where(eq(organizations.id, leaving.organizationId));

    // Oldest first would put the one being deleted on top.
    const response = await request(app.getHttpServer())
      .get("/api/v1/organizations?sortBy=createdAt&sort=asc")
      .set("Cookie", kept.ownerCookie)
      .expect(200);

    const ids = response.body.data.map(
      (organization: { id: string }) => organization.id
    );

    expect(ids).toEqual([kept.organizationId, leaving.organizationId]);
  });

  it("keeps an organization's page from members and unknown ids", async () => {
    const { organizationId, ownerCookie } = await createAdminOrganization(
      app,
      "organization-page-access"
    );

    const { cookie: memberCookie } = await createMemberSession(
      app,
      organizationId,
      "manager",
      "manager@roadvant.test"
    );

    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${organizationId}/overview`)
      .set("Cookie", memberCookie)
      .expect(403);

    await request(app.getHttpServer())
      .get(
        "/api/v1/organizations/11111111-1111-4111-8111-111111111111/overview"
      )
      .set("Cookie", ownerCookie)
      .expect(404);
  });

  it("deletes an organization", async () => {
    const { organizationId, ownerCookie } = await createAdminOrganization(
      app,
      "organization-delete-test"
    );

    await request(app.getHttpServer())
      .delete(`/api/v1/organizations/${organizationId}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    // Erasure runs in the background job; run it here instead of waiting.
    await app.get(OrganizationDeletionService).erase(organizationId);

    const listed = await request(app.getHttpServer())
      .get("/api/v1/organizations")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(listed.body.data).toEqual([]);
  });
});

async function createDelivery(
  app: INestApplication,
  cookie: string,
  customerId: string,
  loadNumber: string
) {
  const response = await request(app.getHttpServer())
    .post("/api/v1/deliveries")
    .set("Cookie", cookie)
    .send({
      customerId,
      loadNumber,
      stops: [
        {
          locationName: "Origin",
          timeZone: "America/Chicago",
          type: "pickup",
        },
        {
          locationName: "Destination",
          timeZone: "America/Chicago",
          type: "dropoff",
        },
      ],
    })
    .expect(201);

  return z.object({ id: z.string() }).parse(response.body);
}
