import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import {
  deliveryTrackingPoints,
  driverRequests,
} from "@/core/database/schemas";
import { TrackingPointsRepository } from "@/deliveries/tracking/tracking-points.repository";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import {
  createTrackingAssignment,
  insertTrackingSession,
} from "./tracking.fixtures";

describe("tracking point identity and assignment metadata", () => {
  let moduleRef: TestingModule;
  let points: TrackingPointsRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([TrackingPointsRepository]);
    points = moduleRef.get(TrackingPointsRepository);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("retains original and normalized capture times separately from receipt and rejects duplicate sequences", async () => {
    const session = await createTrackingAssignment();
    await insertTrackingSession(session);

    const point = {
      sessionId: session.id,
      sequence: 0,
      clientCapturedAt: new Date("2026-10-29T12:00:00Z"),
      capturedAt: new Date("2026-10-29T12:01:00Z"),
      receivedAt: new Date("2026-10-29T15:00:00Z"),
      latitude: 41.99,
      longitude: 21.43,
      accuracy: 2000,
    };

    await points.insertBatch([point]);

    await expect(points.insertBatch([point])).rejects.toMatchObject({
      cause: { code: "23505" },
    });

    expect(await points.findBySequences(session.id, [0])).toMatchObject([
      point,
    ]);

    expect(await points.findBySequences(randomUUID(), [0])).toEqual([]);
    expect(await points.findBySequences(session.id, [])).toEqual([]);

    await Promise.all(
      [
        { ...point, sequence: -1 },
        { ...point, sequence: Number.MAX_SAFE_INTEGER + 1 },
        { ...point, sequence: 1, latitude: 91 },
        { ...point, sequence: 1, longitude: -181 },
        { ...point, sequence: 1, accuracy: -1 },
        { ...point, sequence: 1, accuracy: Number.NaN },
      ].map((invalid) =>
        expect(points.insertBatch([invalid])).rejects.toMatchObject({
          cause: { code: "23514" },
        })
      )
    );

    expect(await db.select().from(deliveryTrackingPoints)).toHaveLength(1);
  });

  it("retains cancelled assignment metadata and permits a replacement active request", async () => {
    const session = await createTrackingAssignment();
    const startedAt = new Date("2026-10-29T12:00:00Z");
    const cancelledAt = new Date("2026-10-29T12:10:00Z");

    await db
      .update(driverRequests)
      .set({
        state: "cancelled",
        startedAt,
        cancelledAt,
        cancelledBy: session.driverId,
      })
      .where(eq(driverRequests.id, session.requestId));

    await db.insert(driverRequests).values({
      deliveryId: session.deliveryId,
      email: "replacement@tracking.test",
      senderId: session.driverId,
    });

    const [original] = await db
      .select()
      .from(driverRequests)
      .where(eq(driverRequests.id, session.requestId));

    expect(original).toMatchObject({
      state: "cancelled",
      startedAt,
      cancelledAt,
      cancelledBy: session.driverId,
    });
  });
});
