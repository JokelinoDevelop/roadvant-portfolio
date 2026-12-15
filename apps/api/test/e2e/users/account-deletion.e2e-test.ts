import type { sendDriverRequestMail, sendOtpMail } from "@roadvant/email";
import { and, eq, like } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";

import {
  deliveries,
  driverRequests,
  notificationEmailHours,
  notifications,
  sessions,
  users,
  verifications,
} from "@/core/database/schemas";
import { ObjectStorage } from "@/core/storage/object-storage";
import { AccountDeletionProcessor } from "@/users/account-deletion/account-deletion.processor";
import { AccountDeletionService } from "@/users/account-deletion/account-deletion.service";
import { profilePictureObjectKey } from "@/users/profile-picture/profile-picture-location";

import { FakeObjectStorage } from "../../helpers/fake-object-storage";
import { drainOutbox } from "../../helpers/outbox";
import { db } from "../../helpers/test-database";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { createDeliveriesHarness } from "../helpers/deliveries-harness";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendOtpMail: vi.fn<typeof sendOtpMail>(),
  sendDriverRequestMail: vi.fn<typeof sendDriverRequestMail>(),
}));

const DRIVER_EMAIL = "leaving-driver@roadvant.test";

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

/** The code the deletion email carries, read where it is stored. */
async function storedCode(email: string) {
  const [row] = await db
    .select({ value: verifications.value })
    .from(verifications)
    .where(eq(verifications.identifier, `account-deletion-otp-${email}`));

  if (!row) {
    throw new Error("No deletion code stored");
  }

  return row.value.slice(0, row.value.lastIndexOf(":"));
}

describe("account deletion (e2e)", () => {
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;
  const storage = new FakeObjectStorage();

  beforeAll(async () => {
    harness = await createDeliveriesHarness((builder) => {
      builder.overrideProvider(ObjectStorage).useValue(storage);
    });
  });

  beforeEach(async () => {
    await harness.reset();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  function server() {
    return harness.app.getHttpServer();
  }

  async function requestCode(cookie: string) {
    await request(server())
      .post("/api/v1/account/deletion/code")
      .set("Cookie", cookie)
      .expect(204);
  }

  /** A delivery the driver accepted, with the request row it accepted. */
  async function acceptedDelivery(loadNumber: string, cookie: string) {
    const delivery = await harness.createDelivery(loadNumber);
    await harness.send(delivery.id, DRIVER_EMAIL);

    const [sent] = await db
      .select({ id: driverRequests.id })
      .from(driverRequests)
      .where(eq(driverRequests.deliveryId, delivery.id));

    if (!sent) {
      throw new Error("Request missing");
    }

    await request(server())
      .post(`/api/v1/driver/requests/${sent.id}/accept`)
      .set("Cookie", cookie)
      .expect(200);

    return { deliveryId: delivery.id, requestId: sent.id };
  }

  it("requires a session", async () => {
    await request(server()).get("/api/v1/account/deletion").expect(401);
    await request(server()).post("/api/v1/account/deletion/code").expect(401);
  });

  it("rejects a wrong code and an expired one", async () => {
    const cookie = await signUpAsRegularUser(app(), "wrong-code@roadvant.test");
    await requestCode(cookie);
    const code = await storedCode("wrong-code@roadvant.test");
    const wrong = code === "000000" ? "111111" : "000000";

    await request(server())
      .post("/api/v1/account/deletion")
      .set("Cookie", cookie)
      .send({ code: wrong })
      .expect(400);

    await db
      .update(verifications)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(like(verifications.identifier, "account-deletion-otp-%"));

    await request(server())
      .post("/api/v1/account/deletion")
      .set("Cookie", cookie)
      .send({ code })
      .expect(400);

    const [account] = await db
      .select({ deletionRequestedAt: users.deletionRequestedAt })
      .from(users)
      .where(eq(users.email, "wrong-code@roadvant.test"));

    expect(account?.deletionRequestedAt).toBeNull();
  });

  it("blocks the sole owner of an organization", async () => {
    const preview = await request(server())
      .get("/api/v1/account/deletion")
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(preview.body.blockers).toStrictEqual([
      { kind: "organization_owner", organizationName: "Deliveries Test" },
    ]);

    await requestCode(harness.brokerCookie);
    const [owner] = await db.select({ email: users.email }).from(users);

    await request(server())
      .post("/api/v1/account/deletion")
      .set("Cookie", harness.brokerCookie)
      .send({ code: await storedCode(owner?.email ?? "") })
      .expect(409);
  });

  it("blocks a driver carrying a load they started", async () => {
    const driverCookie = await harness.verifiedDriver(DRIVER_EMAIL);
    const { requestId } = await acceptedDelivery("STARTED-LOAD", driverCookie);

    await db
      .update(driverRequests)
      .set({ startedAt: new Date() })
      .where(eq(driverRequests.id, requestId));

    const preview = await request(server())
      .get("/api/v1/account/deletion")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(preview.body.blockers).toStrictEqual([
      { kind: "delivery_in_progress", loadNumber: "STARTED-LOAD" },
    ]);

    await requestCode(driverCookie);

    await request(server())
      .post("/api/v1/account/deletion")
      .set("Cookie", driverCookie)
      .send({ code: await storedCode(DRIVER_EMAIL) })
      .expect(409);
  });

  it("withdraws a pending request, tells the broker, and erases the account while the broker keeps its records", async () => {
    const driverCookie = await harness.verifiedDriver(DRIVER_EMAIL);
    const driverId = await userIdOf(DRIVER_EMAIL);

    const finished = await acceptedDelivery("FINISHED-LOAD", driverCookie);

    await db
      .update(driverRequests)
      .set({ startedAt: new Date() })
      .where(eq(driverRequests.id, finished.requestId));

    await db
      .update(deliveries)
      .set({ status: "completed", completedAt: new Date() })
      .where(eq(deliveries.id, finished.deliveryId));

    const pictureKey = profilePictureObjectKey(driverId, "picture-1");
    storage.put(pictureKey, { contentType: "image/jpeg", byteSize: 10 });

    const pending = await harness.createDelivery("PENDING-LOAD");
    await harness.send(pending.id, DRIVER_EMAIL);

    const preview = await request(server())
      .get("/api/v1/account/deletion")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(preview.body).toStrictEqual({
      blockers: [],
      releasableRequestCount: 1,
    });

    await requestCode(driverCookie);

    // Erasure waits, so the account is checked while it is pending.
    const erasureWorker = harness.app.get(AccountDeletionProcessor).worker;
    await erasureWorker.pause();

    await request(server())
      .post("/api/v1/account/deletion")
      .set("Cookie", driverCookie)
      .send({ code: await storedCode(DRIVER_EMAIL) })
      .expect(202);

    // Access ends at once, before erasure runs.
    await request(server())
      .get("/api/v1/account/deletion")
      .set("Cookie", driverCookie)
      .expect(401);

    expect(
      await db.select().from(sessions).where(eq(sessions.userId, driverId))
    ).toStrictEqual([]);

    const [withdrawn] = await db
      .select({ state: driverRequests.state })
      .from(driverRequests)
      .where(eq(driverRequests.deliveryId, pending.id));

    expect(withdrawn?.state).toBe("declined");

    await drainOutbox(harness.app);

    const toldBroker = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.deliveryId, pending.id),
          eq(notifications.kind, "request_declined")
        )
      );

    expect(toldBroker.length).toBeGreaterThan(0);

    // No way back in while erasure is pending: an email sign-in code is
    // refused at session creation.
    await request(server())
      .post("/api/auth/email-otp/send-verification-otp")
      .send({ email: DRIVER_EMAIL, type: "sign-in" })
      .expect(200);

    const [signInCode] = await db
      .select({ value: verifications.value })
      .from(verifications)
      .where(eq(verifications.identifier, `sign-in-otp-${DRIVER_EMAIL}`));

    const otpSignIn = await request(server())
      .post("/api/auth/sign-in/email-otp")
      .send({
        email: DRIVER_EMAIL,
        otp: signInCode?.value.split(":")[0] ?? "",
      });

    expect(otpSignIn.status).toBe(403);

    expect(
      await db.select().from(sessions).where(eq(sessions.userId, driverId))
    ).toStrictEqual([]);

    // A password reset link sent before deleting must not outlive erasure.
    await db.insert(verifications).values({
      identifier: "reset-password:outstanding-token",
      value: driverId,
      expiresAt: new Date(Date.now() + 30 * 60_000),
    });

    // Working hours are personal, kept on a row the erasure must remove.
    const [organization] = await db
      .select({ id: deliveries.organizationId })
      .from(deliveries)
      .where(eq(deliveries.id, pending.id));

    await db.insert(notificationEmailHours).values({
      userId: driverId,
      organizationId: organization?.id ?? "",
      enabled: true,
      startMinute: 480,
      endMinute: 1080,
      days: [1, 2, 3, 4, 5],
    });

    await harness.app.get(AccountDeletionService).eraseAccount(driverId);
    erasureWorker.resume();

    expect(
      await db
        .select()
        .from(notificationEmailHours)
        .where(eq(notificationEmailHours.userId, driverId))
    ).toStrictEqual([]);

    expect(
      await db
        .select()
        .from(verifications)
        .where(eq(verifications.value, driverId))
    ).toStrictEqual([]);

    expect(storage.objects.has(pictureKey)).toBe(false);

    const [erased] = await db
      .select({
        name: users.name,
        email: users.email,
        deletedAt: users.deletedAt,
      })
      .from(users)
      .where(eq(users.id, driverId));

    expect(erased).toMatchObject({
      name: "Regular User",
      email: `deleted-${driverId}@deleted.invalid`,
      deletedAt: expect.any(Date),
    });

    const brokerView = await request(server())
      .get(`/api/v1/deliveries/${finished.deliveryId}`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(brokerView.body.currentRequest).toMatchObject({
      driverName: "Regular User",
      driverImage: null,
      driverPhone: null,
    });

    // The address is free to sign up with again.
    await signUpAsRegularUser(app(), DRIVER_EMAIL);
  });

  it("lets only platform admins delete someone else's account", async () => {
    const memberCookie = await signUpAsRegularUser(
      app(),
      "member@roadvant.test"
    );

    await signUpAsRegularUser(app(), DRIVER_EMAIL);
    const driverId = await userIdOf(DRIVER_EMAIL);

    await request(server())
      .delete(`/api/v1/users/${driverId}`)
      .set("Cookie", memberCookie)
      .expect(403);

    const [admin] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, "superadmin"));

    await request(server())
      .delete(`/api/v1/users/${admin?.id ?? ""}`)
      .set("Cookie", harness.brokerCookie)
      .expect(403);

    await request(server())
      .delete(`/api/v1/users/${driverId}`)
      .set("Cookie", harness.brokerCookie)
      .expect(202);

    const [marked] = await db
      .select({ deletionRequestedAt: users.deletionRequestedAt })
      .from(users)
      .where(eq(users.id, driverId));

    expect(marked?.deletionRequestedAt).toBeInstanceOf(Date);

    await request(server())
      .delete(`/api/v1/users/${driverId}`)
      .set("Cookie", harness.brokerCookie)
      .expect(404);
  });

  function app() {
    return harness.app;
  }
});
