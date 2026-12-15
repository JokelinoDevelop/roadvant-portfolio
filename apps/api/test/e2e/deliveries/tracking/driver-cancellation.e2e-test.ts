import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import request from "supertest";

import {
  deliveries,
  driverRequests,
  deliveryTrackingSessions,
  deliveryTrackingCommands,
  driverCancellationEmails,
  deliveryActivityEvents,
  deliveryStops,
} from "@/core/database/schemas";
import { DriverCancellationEmailRepository } from "@/deliveries/email/driver-cancellation-email.repository";

import { db } from "../../../helpers/test-database";
import { createDriverProgressHarness } from "./driver-progress-harness";

// Cancellations queue a mail; keep the worker away from SMTP.
vi.mock("@roadvant/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@roadvant/email")>()),
  sendDriverCancellationMail: vi.fn(),
}));

describe("driver assignment cancellation (e2e)", () => {
  let h: Awaited<ReturnType<typeof createDriverProgressHarness>>;

  beforeEach(async () => {
    h = await createDriverProgressHarness(h?.app);
  });

  afterAll(async () => {
    await h.app.close();
  });

  it("rolls cancellation back on intent failure, then replays one durable release without erasing milestones", async () => {
    const body = h.startBody();
    await h.start(body).expect(201);
    await h.command(`stops/${h.stopId}/arrival`).expect(200);
    const id = randomUUID();

    const intent = vi
      .spyOn(
        h.app.get(DriverCancellationEmailRepository),
        "recordCancellationEmail"
      )
      .mockRejectedValueOnce(new Error("intent unavailable"));

    await h.command("cancel", id).expect(500);
    intent.mockRestore();

    const [assignment] = await db
      .select()
      .from(driverRequests)
      .where(eq(driverRequests.id, h.assignment.requestId));

    const [delivery] = await db
      .select()
      .from(deliveries)
      .where(eq(deliveries.id, h.assignment.deliveryId));

    expect(assignment?.state).toBe("accepted");
    expect(delivery?.status).toBe("active");

    expect(
      await h
        .get("current")
        .expect(200)
        .then((response) => response.body.session.id)
    ).toBe(body.sessionId);

    expect(await db.select().from(driverCancellationEmails)).toHaveLength(0);

    expect(
      await db
        .select()
        .from(deliveryTrackingCommands)
        .where(eq(deliveryTrackingCommands.commandId, id))
    ).toHaveLength(0);

    const first = await h.command("cancel", id).expect(200);

    expect(
      await h
        .command("cancel", id)
        .expect(200)
        .then((response) => response.body)
    ).toEqual(first.body);

    await h.command("cancel").expect(409);

    const [released] = await db
      .select()
      .from(driverRequests)
      .where(eq(driverRequests.id, h.assignment.requestId));

    const emails = await db.select().from(driverCancellationEmails);
    expect(emails).toHaveLength(1);
    expect(emails[0]?.recipientId).toBe(released?.senderId);

    expect(released).toMatchObject({
      state: "cancelled",
      cancelledBy: h.owner.id,
      matchedUserId: h.owner.id,
    });

    expect(released?.cancelledAt).toBeTruthy();

    const [releasedDelivery] = await db
      .select()
      .from(deliveries)
      .where(eq(deliveries.id, h.assignment.deliveryId));

    const [retainedStop] = await db
      .select()
      .from(deliveryStops)
      .where(eq(deliveryStops.id, h.stopId));

    expect(releasedDelivery?.status).toBe("awaiting_driver");
    expect(retainedStop?.arrivedAt).toBeTruthy();
    const events = await db.select().from(deliveryActivityEvents);

    expect(
      events.filter((e) => e.details.kind === "driver_progress")
    ).toHaveLength(1);

    expect(
      events.filter(
        (e) => e.details.kind === "tracking" && e.details.action === "ended"
      )
    ).toHaveLength(1);

    const [session] = await db.select().from(deliveryTrackingSessions);
    expect(session?.endReason).toBe("driver_cancellation");
    await h.detail().expect(404);

    const history = await request(h.app.getHttpServer())
      .get("/api/v1/driver/deliveries?view=history")
      .set("Cookie", h.owner.cookie)
      .expect(200);

    expect(JSON.stringify(history.body)).not.toContain(h.assignment.requestId);
  });

  it("allows cancellation before starting and rejects unauthenticated commands", async () => {
    await request(h.app.getHttpServer())
      .post(`/api/v1/driver/deliveries/${h.assignment.requestId}/cancel`)
      .send({ commandId: randomUUID() })
      .expect(401);

    await h.command("cancel", randomUUID(), h.foreign.cookie).expect(404);
    await h.command("cancel").expect(200);

    expect(await db.select().from(driverCancellationEmails)).toHaveLength(1);

    expect(await db.select().from(deliveryTrackingSessions)).toHaveLength(0);
  });

  it("serializes competing completion and cancellation commands", async () => {
    await h.start().expect(201);

    await db
      .update(deliveryStops)
      .set({ arrivedAt: new Date(), departedAt: new Date() })
      .where(eq(deliveryStops.deliveryId, h.assignment.deliveryId));

    const results = await Promise.all([
      h.command("complete"),
      h.command("cancel"),
    ]);

    expect(results.map((response) => response.status).toSorted()).toEqual([
      200, 409,
    ]);

    const [delivery] = await db
      .select()
      .from(deliveries)
      .where(eq(deliveries.id, h.assignment.deliveryId));

    const emails = await db.select().from(driverCancellationEmails);
    expect(emails).toHaveLength(delivery?.status === "completed" ? 0 : 1);
    await h.get("current").expect(200).expect({ session: null });
  });
});
