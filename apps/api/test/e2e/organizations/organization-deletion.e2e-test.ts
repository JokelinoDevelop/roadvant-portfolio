import type { sendOrganizationNoticeMail, sendOtpMail } from "@roadvant/email";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";
import { z } from "zod";

import {
  customers,
  deliveries,
  deliveryStops,
  driverCancellationEmails,
  driverRequests,
  stopMilestoneHistory,
  members,
  organizations,
  users,
  verifications,
} from "@/core/database/schemas";
import { ObjectStorage } from "@/core/storage/object-storage";
import { OrganizationDeletionService } from "@/organizations/deletion/organization-deletion.service";
import { OrganizationExportProcessor } from "@/organizations/export/organization-export.processor";
import { OrganizationExportService } from "@/organizations/export/organization-export.service";

import { FakeObjectStorage } from "../../helpers/fake-object-storage";
import { db } from "../../helpers/test-database";
import {
  signInAsRegularUser,
  signUpAsRegularUser,
} from "../helpers/auth-helper";
import { createDeliveriesHarness } from "../helpers/deliveries-harness";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendOtpMail: vi.fn<typeof sendOtpMail>(),
  sendOrganizationNoticeMail: vi.fn<typeof sendOrganizationNoticeMail>(),
}));

const exportSchema = z.object({
  export: z.object({ id: z.uuid(), status: z.string() }).nullable(),
});

async function organizationIdOf(name: string) {
  const [organization] = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.name, name));

  if (!organization) {
    throw new Error(`Organization ${name} missing`);
  }

  return organization.id;
}

async function userIdOf(email: string) {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));

  if (!user) {
    throw new Error(`User ${email} missing`);
  }

  return user.id;
}

async function ownerEmail() {
  const organizationId = await organizationIdOf("Deliveries Test");

  const [owner] = await db
    .select({ email: users.email })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .where(
      and(eq(members.organizationId, organizationId), eq(members.role, "owner"))
    );

  return owner?.email ?? "";
}

describe("organization deletion and export (e2e)", () => {
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;
  const storage = new FakeObjectStorage();

  beforeAll(async () => {
    harness = await createDeliveriesHarness((builder) => {
      builder.overrideProvider(ObjectStorage).useValue(storage);
    });
  });

  beforeEach(async () => {
    storage.clear();
    await harness.reset();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  function server() {
    return harness.app.getHttpServer();
  }

  async function scheduleDeletion(cookie: string, email: string) {
    await request(server())
      .post("/api/v1/organizations/deletion/code")
      .set("Cookie", cookie)
      .expect(204);

    const [row] = await db
      .select({ value: verifications.value })
      .from(verifications)
      .where(
        eq(verifications.identifier, `organization-deletion-otp-${email}`)
      );

    return request(server())
      .post("/api/v1/organizations/deletion")
      .set("Cookie", cookie)
      .send({ name: "Deliveries Test", code: row?.value.split(":")[0] ?? "" });
  }

  /** A second organization owned by someone else, with its own files. */
  async function otherOrganization() {
    await signUpAsRegularUser(harness.app, "other-owner@roadvant.test");
    const otherOwnerId = await userIdOf("other-owner@roadvant.test");

    await request(server())
      .post("/api/v1/organizations")
      .set("Cookie", harness.brokerCookie)
      .send({
        name: "Other Freight",
        slug: "other-freight",
        userId: otherOwnerId,
      })
      .expect(201);

    const otherId = await organizationIdOf("Other Freight");
    const otherKey = `delivery-documents/${otherId}/delivery/document`;
    storage.put(otherKey, { byteSize: 1, contentType: "application/pdf" });

    return { otherId, otherKey };
  }

  it("lets only the owner schedule, and checks the typed name", async () => {
    await signUpAsRegularUser(harness.app, "member@roadvant.test");

    await db.insert(members).values({
      organizationId: await organizationIdOf("Deliveries Test"),
      userId: await userIdOf("member@roadvant.test"),
      role: "dispatcher",
    });

    const memberCookie = await signInAsRegularUser(
      harness.app,
      "member@roadvant.test"
    );

    await request(server())
      .post("/api/v1/organizations/deletion/code")
      .set("Cookie", memberCookie)
      .expect(403);

    await request(server())
      .post("/api/v1/organizations/deletion/code")
      .set("Cookie", harness.brokerCookie)
      .expect(204);

    await request(server())
      .post("/api/v1/organizations/deletion")
      .set("Cookie", harness.brokerCookie)
      .send({ name: "Wrong Name", code: "123456" })
      .expect(400);
  });

  it("locks writes but not reads, export or cancel, and cancelling unlocks", async () => {
    const response = await scheduleDeletion(
      harness.brokerCookie,
      await ownerEmail()
    );

    expect(response.status).toBe(200);
    expect(response.body.deletionScheduledFor).toEqual(expect.any(String));

    await request(server())
      .post("/api/v1/customers")
      .set("Cookie", harness.brokerCookie)
      .send({ name: "Blocked customer" })
      .expect(409);

    await request(server())
      .get("/api/v1/customers")
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    await request(server())
      .post("/api/v1/organizations/export")
      .set("Cookie", harness.brokerCookie)
      .expect(202);

    await request(server())
      .post("/api/v1/organizations/deletion/cancel")
      .set("Cookie", harness.brokerCookie)
      .expect(200, { deletionRequestedAt: null, deletionScheduledFor: null });

    await request(server())
      .post("/api/v1/customers")
      .set("Cookie", harness.brokerCookie)
      .send({ name: "Allowed again" })
      .expect(201);
  });

  it("erases the organization's rows and files after the grace period and leaves others alone", async () => {
    const { otherId, otherKey } = await otherOrganization();
    const organizationId = await organizationIdOf("Deliveries Test");
    const delivery = await harness.createDelivery("ERASED-LOAD");
    await harness.verifiedDriver("erased-driver@roadvant.test");
    await harness.send(delivery.id, "erased-driver@roadvant.test");

    // History whose foreign keys would refuse a plain cascade.
    const [stop] = await db
      .select({ id: deliveryStops.id })
      .from(deliveryStops)
      .where(eq(deliveryStops.deliveryId, delivery.id));

    const [pendingRequest] = await db
      .select({ id: driverRequests.id })
      .from(driverRequests)
      .where(eq(driverRequests.deliveryId, delivery.id));

    const ownerId = await userIdOf(await ownerEmail());

    await db.insert(stopMilestoneHistory).values({
      stopId: stop?.id ?? "",
      milestone: "arrival",
      newValue: new Date(),
      actorId: ownerId,
      source: "broker",
    });

    await db.insert(driverCancellationEmails).values({
      requestId: pendingRequest?.id ?? "",
      recipientId: ownerId,
      createdAt: new Date(),
    });

    const ownKey = `proof-of-delivery/${organizationId}/delivery/stop/file.jpg`;
    storage.put(ownKey, { byteSize: 1, contentType: "image/jpeg" });

    const scheduled = await scheduleDeletion(
      harness.brokerCookie,
      await ownerEmail()
    );

    // With the body, so an intermittent refusal names its reason.
    expect({ status: scheduled.status, body: scheduled.body }).toMatchObject({
      status: 200,
    });

    // Scheduling withdrew the pending request, telling the driver.
    const [withdrawn] = await db
      .select({ state: driverRequests.state })
      .from(driverRequests)
      .where(eq(driverRequests.deliveryId, delivery.id));

    expect(withdrawn?.state).toBe("revoked");

    const service = harness.app.get(OrganizationDeletionService);

    // Not yet due: nothing is erased.
    await service.erase(organizationId);
    expect(await organizationIdOf("Deliveries Test")).toBe(organizationId);

    await db
      .update(organizations)
      .set({ deletionScheduledFor: new Date(Date.now() - 1000) })
      .where(eq(organizations.id, organizationId));

    await service.erase(organizationId);

    expect(
      await db
        .select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
    ).toStrictEqual([]);

    expect(
      await db
        .select({ id: customers.id })
        .from(customers)
        .where(eq(customers.organizationId, organizationId))
    ).toStrictEqual([]);

    expect(
      await db
        .select({ id: deliveries.id })
        .from(deliveries)
        .where(eq(deliveries.id, delivery.id))
    ).toStrictEqual([]);

    expect(storage.objects.has(ownKey)).toBe(false);

    expect(await organizationIdOf("Other Freight")).toBe(otherId);
    expect(storage.objects.has(otherKey)).toBe(true);

    // A retry after erasure does nothing.
    await expect(service.erase(organizationId)).resolves.toBeUndefined();
  });

  it("stops drivers writing to a locked organization's delivery while they can still read it", async () => {
    const driverCookie = await harness.verifiedDriver(
      "locked-driver@roadvant.test"
    );

    const delivery = await harness.createDelivery("LOCKED-LOAD");

    await harness.send(delivery.id, "locked-driver@roadvant.test");

    const [sent] = await db
      .select({ id: driverRequests.id })
      .from(driverRequests)
      .where(eq(driverRequests.deliveryId, delivery.id));

    const requestId = sent?.id ?? "";

    await request(server())
      .post(`/api/v1/driver/requests/${requestId}/accept`)
      .set("Cookie", driverCookie)
      .expect(200);

    const scheduled = await scheduleDeletion(
      harness.brokerCookie,
      await ownerEmail()
    );

    // With the body, so an intermittent refusal names its reason.
    expect({ status: scheduled.status, body: scheduled.body }).toMatchObject({
      status: 200,
    });

    await request(server())
      .post(`/api/v1/driver/deliveries/${requestId}/messages`)
      .set("Cookie", driverCookie)
      .send({ body: "On my way" })
      .expect(409);

    await request(server())
      .get(`/api/v1/driver/deliveries/${requestId}`)
      .set("Cookie", driverCookie)
      .expect(200);
  });

  it("builds an export only its organization's owner can download", async () => {
    await otherOrganization();

    const otherOwnerCookie = await signInAsRegularUser(
      harness.app,
      "other-owner@roadvant.test"
    );

    // The test builds the export itself, so the worker cannot finish it first.
    const exportWorker = harness.app.get(OrganizationExportProcessor).worker;
    await exportWorker.pause();

    const requestResponse = await request(server())
      .post("/api/v1/organizations/export")
      .set("Cookie", harness.brokerCookie)
      .expect(202);

    const requested = exportSchema.parse(requestResponse.body);

    const exportId = requested.export?.id ?? "";

    await request(server())
      .post("/api/v1/organizations/export")
      .set("Cookie", harness.brokerCookie)
      .expect(409);

    await harness.app.get(OrganizationExportService).build(exportId);
    exportWorker.resume();

    const download = await request(server())
      .get(`/api/v1/organizations/export/${exportId}/download-url`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(download.body.url).toContain("organization-exports/");

    await request(server())
      .get(`/api/v1/organizations/export/${exportId}/download-url`)
      .set("Cookie", otherOwnerCookie)
      .expect(404);
  });
});
