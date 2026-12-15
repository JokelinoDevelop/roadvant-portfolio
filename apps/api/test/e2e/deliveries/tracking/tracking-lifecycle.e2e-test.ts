import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { ClsService } from "nestjs-cls";
import request from "supertest";

import {
  deliveries,
  deliveryStops,
  deliveryTrackingSessions,
  driverRequests,
} from "@/core/database/schemas";
import { DeliveriesService } from "@/deliveries/delivery/deliveries.service";
import { DeliveryTransactionsService } from "@/deliveries/delivery/delivery-transactions.service";
import { BrokerDriverRequestsService } from "@/deliveries/driver-requests/broker-driver-requests.service";
import { TrackingSessionsRepository } from "@/deliveries/tracking/tracking-sessions.repository";

import { db } from "../../../helpers/test-database";
import { trackingGate } from "../../../integration/deliveries/tracking/tracking.fixtures";
import { createTrackingHarness } from "./tracking-harness";

// Cancellations queue a mail; keep the worker away from SMTP.
vi.mock("@roadvant/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@roadvant/email")>()),
  sendDriverCancellationMail: vi.fn(),
}));

describe("terminal tracking lifecycle (e2e)", () => {
  let h: Awaited<ReturnType<typeof createTrackingHarness>>;

  beforeEach(async () => {
    h = await createTrackingHarness(h?.app);
  });

  afterAll(async () => {
    await h.app.close();
  });

  async function brokerAction(action: string) {
    const assignmentFixture = h.assignment;

    const [assignment] = await db
      .select()
      .from(driverRequests)
      .where(eq(driverRequests.id, assignmentFixture.requestId));

    if (!assignment) {
      throw new Error("Missing assignment fixture");
    }

    const actorId = assignment.senderId;

    return h.app.get(ClsService).run(() => {
      if (action === "complete" || action === "cancel") {
        const deliveryService = h.app.get(DeliveriesService);

        return h.app
          .get(DeliveryTransactionsService)
          .withLockedDelivery(assignmentFixture.deliveryId, [], () =>
            deliveryService[action](
              assignmentFixture.organizationId,
              assignmentFixture.deliveryId,
              actorId
            )
          );
      }

      const service = h.app.get(BrokerDriverRequestsService);

      if (action === "revoke") {
        return service.revoke(
          assignmentFixture.organizationId,
          assignmentFixture.deliveryId,
          assignmentFixture.requestId,
          actorId
        );
      }

      // Exercise the real reassignment transaction without handing off to SMTP.
      return service.sendTransaction(
        assignmentFixture.organizationId,
        assignmentFixture.deliveryId,
        actorId,
        { email: "replacement@tracking.test" }
      );
    });
  }

  async function plan(departed = true) {
    const stopTypes: ("pickup" | "dropoff")[] = ["pickup", "dropoff"];

    await db.insert(deliveryStops).values(
      stopTypes.map((type, position) => ({
        deliveryId: h.assignment.deliveryId,
        position,
        type,
        timeZone: "UTC",
        locationName: "Warehouse",
        street: "Street",
        city: "City",
        country: "US",
        arrivedAt: departed ? new Date() : null,
        departedAt: departed ? new Date() : null,
      }))
    );
  }

  it.each(["complete", "cancel", "revoke", "reassign"])(
    "closes on broker %s and accepts only original pre-cutoff history",
    async (action) => {
      await plan();
      const body = h.startBody();
      const started = await h.start(body).expect(201);
      await brokerAction(action);

      const session = await h
        .get(`sessions/${body.sessionId}`)
        .expect(200)
        .then((response) => response.body);

      expect(session.endedAt).toBeTruthy();

      expect(session.endReason).toBe(
        action === "complete" ? "completed" : "broker_action"
      );

      await h.get("current").expect(200).expect({ session: null });

      const offset =
        new Date(body.clientStartedAt).getTime() -
        new Date(started.body.serverStartedAt).getTime();

      const boundary = new Date(session.endedAt).getTime() + offset;
      const point = { latitude: 1, longitude: 2, accuracy: null };

      await h
        .post(`${body.sessionId}/points`, {
          installationId: body.installationId,
          points: [
            {
              ...point,
              sequence: 0,
              clientCapturedAt: new Date(boundary).toISOString(),
            },
            {
              ...point,
              sequence: 1,
              clientCapturedAt: new Date(boundary + 1).toISOString(),
            },
          ],
        })
        .expect(200)
        .expect({
          acknowledged: [0],
          rejected: [{ index: 1, sequence: 1, code: "after_cutoff" }],
        });

      if (action !== "complete") {
        await request(h.app.getHttpServer())
          .get(`/api/v1/driver/deliveries/${h.assignment.requestId}`)
          .set("Cookie", h.owner.cookie)
          .expect(404);
      }
    }
  );

  it.each(["revoke", "reassign", "cancel", "complete"])(
    "serializes start racing broker %s without an open orphan",
    async (action) => {
      await plan();
      const results = await Promise.all([h.start(), brokerAction(action)]);
      expect([201, 409]).toContain(results[0].status);
      await h.get("current").expect(200).expect({ session: null });
      const sessions = await db.select().from(deliveryTrackingSessions);
      expect(sessions.every((s) => s.endedAt !== null)).toBe(true);
      await h.start().expect(409);
    }
  );

  it("rolls broker completion back when the current plan is unfinished", async () => {
    await plan(false);
    const body = h.startBody();
    await h.start(body).expect(201);
    await expect(brokerAction("complete")).rejects.toThrow();

    expect(
      await h
        .get("current")
        .expect(200)
        .then((response) => response.body.session.id)
    ).toBe(body.sessionId);

    const [delivery] = await db.select().from(deliveries);
    expect(delivery?.status).toBe("active");
  });

  it.each(["start", "progress"])(
    "rechecks stale %s authorization after revocation commits",
    async (action) => {
      await plan(false);

      if (action === "progress") {
        await h.start().expect(201);
      }

      const sessions = h.app.get(TrackingSessionsRepository);
      const original = sessions.findAssignment.bind(sessions);
      const read = trackingGate();
      const release = trackingGate();

      const barrier = vi
        .spyOn(sessions, "findAssignment")
        .mockImplementationOnce(async (id) => {
          const snapshot = await original(id);
          read.resolve();
          await release.promise;

          return snapshot;
        });

      const [stop] = await db
        .select()
        .from(deliveryStops)
        .where(eq(deliveryStops.deliveryId, h.assignment.deliveryId));

      const operation =
        action === "start"
          ? h.start()
          : request(h.app.getHttpServer())
              .post(
                `/api/v1/driver/deliveries/${h.assignment.requestId}/stops/${stop?.id}/arrival`
              )
              .set("Cookie", h.owner.cookie)
              .send({ commandId: randomUUID() });

      const pending = Promise.resolve(operation);

      try {
        await read.promise;
        await brokerAction("revoke");
      } finally {
        release.resolve();
      }

      const response = await pending;
      expect(response.status).toBe(409);
      barrier.mockRestore();
      await h.get("current").expect(200).expect({ session: null });

      const [unchanged] = await db
        .select()
        .from(deliveryStops)
        .where(eq(deliveryStops.id, stop?.id ?? randomUUID()));

      expect(unchanged?.arrivedAt).toBeNull();
    }
  );
});
