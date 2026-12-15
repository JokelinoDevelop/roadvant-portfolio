import { randomUUID } from "node:crypto";

import { sendDriverCancellationMail } from "@roadvant/email";
import { eq } from "drizzle-orm";

import {
  deliveries,
  driverCancellationEmails,
  deliveryActivityEvents,
  users,
} from "@/core/database/schemas";
import { ActivityWriterRepository } from "@/deliveries/activity/activity-writer.repository";
import { DriverCancellationEmailOutcomeService } from "@/deliveries/email/driver-cancellation-email-outcome.service";
import { DriverCancellationEmailProcessor } from "@/deliveries/email/driver-cancellation-email.processor";
import { DriverCancellationEmailQueue } from "@/deliveries/email/driver-cancellation-email.queue";
import { DriverCancellationEmailReconciler } from "@/deliveries/email/driver-cancellation-email.reconciler";
import { DriverCancellationEmailRepository } from "@/deliveries/email/driver-cancellation-email.repository";
import { env } from "@/env";

import { db } from "../../../helpers/test-database";
import { createDriverProgressHarness } from "./driver-progress-harness";

vi.mock("@roadvant/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@roadvant/email")>()),
  sendDriverCancellationMail: vi.fn(),
}));

async function intent() {
  const [row] = await db.select().from(driverCancellationEmails);

  if (!row) {
    throw new Error("Missing cancellation intent fixture");
  }

  return row;
}

function readyForRetry() {
  return db
    .update(driverCancellationEmails)
    .set({ nextAttemptAt: new Date(0), claimExpiresAt: new Date(0) });
}

describe("durable cancellation email", () => {
  let h: Awaited<ReturnType<typeof createDriverProgressHarness>>;

  beforeEach(async () => {
    h = await createDriverProgressHarness(h?.app);
    // Pausing the worker also holds back the scheduled reconcile job, so the
    // test drives the reconciler itself.
    await h.app.get(DriverCancellationEmailProcessor).worker.pause();

    vi.mocked(sendDriverCancellationMail)
      .mockReset()
      .mockResolvedValue({
        accepted: [],
        rejected: [],
        pending: [],
        response: "250 OK",
        messageId: "test",
        envelope: { from: "test@example.test", to: [] },
      });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await h.app.close();
  });

  const processIntent = () =>
    h.app
      .get(DriverCancellationEmailProcessor)
      .dispatch(h.assignment.requestId);

  it("recovers enqueue failure after committed cancellation and sends once on replay", async () => {
    const enqueue = vi
      .spyOn(h.app.get(DriverCancellationEmailQueue), "enqueue")
      .mockRejectedValue(new Error("Redis offline"));

    const commandId = randomUUID();
    await h.command("cancel", commandId).expect(200);
    await h.app.get(DriverCancellationEmailReconciler).runOnce();
    expect(await intent()).toMatchObject({ status: "queued", attemptCount: 0 });
    const emailIntent = await intent();

    const [recipient] = await db
      .select()
      .from(users)
      .where(eq(users.id, emailIntent.recipientId));

    expect(recipient?.id).not.toBe(h.owner.id);
    const original = await h.command("cancel", commandId).expect(200);
    expect(original.body.requestId).toBe(h.assignment.requestId);
    expect(await db.select().from(driverCancellationEmails)).toHaveLength(1);
    enqueue.mockRestore();
    await h.app.get(DriverCancellationEmailReconciler).runOnce();
    await processIntent();
    await processIntent();
    expect(sendDriverCancellationMail).toHaveBeenCalledTimes(1);

    expect(sendDriverCancellationMail).toHaveBeenCalledWith(
      recipient?.email,
      expect.objectContaining({
        loadNumber: expect.any(String),
        driverName: expect.any(String),
        driverEmail: expect.any(String),
        cancelledAt: expect.any(String),
        deliveryUrl: `${env.WEB_APP_URL}/deliveries/${h.assignment.deliveryId}`,
      })
    );

    expect(await intent()).toMatchObject({ status: "sent", attemptCount: 1 });
    const events = await db.select().from(deliveryActivityEvents);

    expect(
      events.filter(
        (e) =>
          e.details.kind === "cancellation_email" && e.details.status === "sent"
      )
    ).toHaveLength(1);
  });

  it("bounds SMTP failures across fresh jobs and preserves the released delivery", async () => {
    vi.mocked(sendDriverCancellationMail).mockRejectedValue(
      new Error("SMTP credentials must stay private")
    );

    await h.command("cancel").expect(200);
    await processIntent();
    expect(await intent()).toMatchObject({ status: "queued", attemptCount: 1 });
    await processIntent(); // retry deadline has not elapsed
    expect(sendDriverCancellationMail).toHaveBeenCalledTimes(1);
    await readyForRetry();
    await processIntent();
    await readyForRetry();
    await processIntent();
    await readyForRetry();
    await processIntent();
    expect(sendDriverCancellationMail).toHaveBeenCalledTimes(3);
    expect(await intent()).toMatchObject({ status: "failed", attemptCount: 3 });

    const [delivery] = await db
      .select()
      .from(deliveries)
      .where(eq(deliveries.id, h.assignment.deliveryId));

    expect(delivery?.status).toBe("awaiting_driver");
    const events = await db.select().from(deliveryActivityEvents);

    expect(
      events.filter(
        (e) =>
          e.details.kind === "cancellation_email" &&
          e.details.status === "failed"
      )
    ).toHaveLength(1);

    expect(JSON.stringify(events)).not.toContain("SMTP credentials");
  });

  it("recovers expired claims and fences older success, failure, and retry writes", async () => {
    await h.command("cancel").expect(200);
    const repository = h.app.get(DriverCancellationEmailRepository);
    const outcomes = h.app.get(DriverCancellationEmailOutcomeService);
    const id = h.assignment.requestId;
    expect(await repository.claim(id)).toBe(1);
    expect(await repository.claim(id)).toBeNull();
    await readyForRetry();
    await outcomes.markSent(id, 1);

    expect(await intent()).toMatchObject({
      status: "sending",
      attemptCount: 1,
    });

    expect(await repository.claim(id)).toBe(2);
    await outcomes.markSent(id, 1);
    await outcomes.markFailed(id, 1, "old attempt");
    await repository.releaseForRetry(id, 1);

    expect(await intent()).toMatchObject({
      status: "sending",
      attemptCount: 2,
    });

    await readyForRetry();
    expect(await repository.claim(id)).toBe(3);
    await readyForRetry();
    await h.app.get(DriverCancellationEmailReconciler).runOnce();
    expect(await intent()).toMatchObject({ status: "failed", attemptCount: 3 });
    await outcomes.markSent(id, 3);
    expect(await intent()).toMatchObject({ status: "failed" });
  });

  it("delivers reconciled work through the registered BullMQ worker", async () => {
    await h.command("cancel").expect(200);
    await h.app.get(DriverCancellationEmailReconciler).runOnce();
    await h.app.get(DriverCancellationEmailProcessor).worker.resume();

    await vi.waitFor(
      async () => {
        expect(await intent()).toMatchObject({ status: "sent" });
      },
      { timeout: 5000 }
    );

    expect(sendDriverCancellationMail).toHaveBeenCalledTimes(1);
  });

  it("recovers uncertain SMTP completion with an informational duplicate and one sent event", async () => {
    await h.command("cancel").expect(200);

    vi.spyOn(
      h.app.get(ActivityWriterRepository),
      "append"
    ).mockRejectedValueOnce(new Error("DB disconnected after SMTP"));

    await expect(processIntent()).rejects.toThrow("DB disconnected");

    expect(await intent()).toMatchObject({
      status: "sending",
      attemptCount: 1,
    });

    await readyForRetry();
    await processIntent();
    expect(sendDriverCancellationMail).toHaveBeenCalledTimes(2);
    expect(await intent()).toMatchObject({ status: "sent", attemptCount: 2 });
  });
});
