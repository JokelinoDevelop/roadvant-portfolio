import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import {
  deliveries,
  deliveryRouteSummaries,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
} from "@/core/database/schemas";
import { TrackingRetentionRepository } from "@/deliveries/tracking/retention/tracking-retention.repository";
import { TrackingRetentionService } from "@/deliveries/tracking/retention/tracking-retention.service";
import { TripSummaryRepository } from "@/deliveries/tracking/trip-summary/trip-summary.repository";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import {
  createTrackingAssignment,
  insertTrackingSession,
} from "./tracking.fixtures";

/** The job's clock: three years after it is 2027-01-01T00:00:00Z. */
const NOW = new Date("2030-01-01T00:00:00Z");

type DeliveryState =
  | { status: "completed"; completedAt: Date }
  | { status: "cancelled"; cancelledAt: Date }
  | { status: "active" };

/** A delivery (in its own organization) with a two-point recorded route. */
async function recordedDelivery(state: DeliveryState) {
  const session = await createTrackingAssignment();
  await insertTrackingSession(session);

  await db.insert(deliveryTrackingPoints).values(
    [0, 1].map((sequence) => ({
      sessionId: session.id,
      sequence,
      clientCapturedAt: new Date(`2026-10-29T12:0${sequence}:00Z`),
      capturedAt: new Date(`2026-10-29T12:0${sequence}:00Z`),
      latitude: 41.99 + sequence / 100,
      longitude: 21.43,
      accuracy: 5,
    }))
  );

  await db
    .update(deliveries)
    .set(state)
    .where(eq(deliveries.id, session.deliveryId));

  return session;
}

async function routeOf(deliveryId: string) {
  const sessions = await db
    .select({ id: deliveryTrackingSessions.id })
    .from(deliveryTrackingSessions)
    .where(eq(deliveryTrackingSessions.deliveryId, deliveryId));

  const points = await db
    .select({ id: deliveryTrackingPoints.id })
    .from(deliveryTrackingPoints)
    .innerJoin(
      deliveryTrackingSessions,
      eq(deliveryTrackingSessions.id, deliveryTrackingPoints.sessionId)
    )
    .where(eq(deliveryTrackingSessions.deliveryId, deliveryId));

  return { sessions: sessions.length, points: points.length };
}

describe("tracking route retention", () => {
  let moduleRef: TestingModule;
  let retention: TrackingRetentionService;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      TrackingRetentionRepository,
      TrackingRetentionService,
      TripSummaryRepository,
    ]);

    retention = moduleRef.get(TrackingRetentionService);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("purges routes of deliveries closed past the period and keeps their trip figures", async () => {
    const completed = await recordedDelivery({
      status: "completed",
      completedAt: new Date("2026-12-31T23:59:59Z"),
    });

    const cancelled = await recordedDelivery({
      status: "cancelled",
      cancelledAt: new Date("2026-06-01T00:00:00Z"),
    });

    await retention.purgeBatch(NOW, new Set());

    expect(await routeOf(completed.deliveryId)).toStrictEqual({
      sessions: 0,
      points: 0,
    });

    expect(await routeOf(cancelled.deliveryId)).toStrictEqual({
      sessions: 0,
      points: 0,
    });

    const [summary] = await db
      .select()
      .from(deliveryRouteSummaries)
      .where(eq(deliveryRouteSummaries.deliveryId, completed.deliveryId));

    expect(summary).toMatchObject({
      organizationId: completed.organizationId,
      sampleCount: 2,
      trackedFrom: new Date("2026-10-29T12:00:00Z"),
      trackedUntil: new Date("2026-10-29T12:01:00Z"),
      routeHistoryRemovedAt: NOW,
    });
  });

  it("keeps routes just inside the period and every open delivery's route", async () => {
    const recent = await recordedDelivery({
      status: "completed",
      completedAt: new Date("2027-01-01T00:00:01Z"),
    });

    const open = await recordedDelivery({ status: "active" });

    const expired = await recordedDelivery({
      status: "completed",
      completedAt: new Date("2026-01-01T00:00:00Z"),
    });

    await retention.purgeBatch(NOW, new Set());

    expect(await routeOf(recent.deliveryId)).toStrictEqual({
      sessions: 1,
      points: 2,
    });

    expect(await routeOf(open.deliveryId)).toStrictEqual({
      sessions: 1,
      points: 2,
    });

    // Another organization's expired route went without touching these.
    expect(await routeOf(expired.deliveryId)).toStrictEqual({
      sessions: 0,
      points: 0,
    });

    expect(
      await db
        .select({ id: deliveryRouteSummaries.deliveryId })
        .from(deliveryRouteSummaries)
    ).toStrictEqual([{ id: expired.deliveryId }]);
  });

  it("finds nothing more once a purge has run", async () => {
    await recordedDelivery({
      status: "completed",
      completedAt: new Date("2026-01-01T00:00:00Z"),
    });

    expect(await retention.purgeBatch(NOW, new Set())).toBe(1);
    expect(await retention.purgeBatch(NOW, new Set())).toBe(0);
  });
});
