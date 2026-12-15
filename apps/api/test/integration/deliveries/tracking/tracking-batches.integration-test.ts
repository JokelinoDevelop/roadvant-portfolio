import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq, sql } from "drizzle-orm";
import { vi } from "vitest";

import {
  deliveryTrackingPoints,
  deliveryTrackingSessions,
} from "@/core/database/schemas";
import { OrganizationLockRepository } from "@/core/organization-lock/organization-lock.repository";
import { OrganizationLockService } from "@/core/organization-lock/organization-lock.service";
import { ActivityWriterRepository } from "@/deliveries/activity/activity-writer.repository";
import { DeliveryLocksRepository } from "@/deliveries/delivery/delivery-locks.repository";
import { DeliveryTransactionsService } from "@/deliveries/delivery/delivery-transactions.service";
import { GeofenceEvaluationQueue } from "@/deliveries/geofencing/geofence-evaluation.queue";
import { RemainingDistanceQueue } from "@/deliveries/routing/remaining-distance.queue";
import { TrackingClosureService } from "@/deliveries/tracking/tracking-closure.service";
import { TrackingCommandsRepository } from "@/deliveries/tracking/tracking-commands.repository";
import { TrackingCommandsService } from "@/deliveries/tracking/tracking-commands.service";
import { TrackingPointsRepository } from "@/deliveries/tracking/tracking-points.repository";
import { TrackingPointsService } from "@/deliveries/tracking/tracking-points.service";
import { TrackingSessionsRepository } from "@/deliveries/tracking/tracking-sessions.repository";
import { TrackingSessionsService } from "@/deliveries/tracking/tracking-sessions.service";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import { createTrackingAssignment } from "./tracking.fixtures";

describe("tracking batch writes and domain commands", () => {
  let moduleRef: TestingModule;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      ActivityWriterRepository,
      TrackingClosureService,
      TrackingCommandsRepository,
      TrackingCommandsService,
      DeliveryLocksRepository,
      TrackingPointsRepository,
      TrackingPointsService,
      TrackingSessionsRepository,
      TrackingSessionsService,
      DeliveryTransactionsService,
      OrganizationLockRepository,
      OrganizationLockService,
      // Routing jobs are outside this boundary; ingestion only queues them.
      {
        provide: RemainingDistanceQueue,
        useValue: { scheduleAfterUpload: vi.fn() },
      },
      {
        provide: GeofenceEvaluationQueue,
        useValue: { scheduleSession: vi.fn() },
      },
    ]);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("persists a full batch with one insert while preserving duplicate ordering and invalid neighbors", async () => {
    const assignment = await createTrackingAssignment();
    const sessions = moduleRef.get(TrackingSessionsService);
    const points = moduleRef.get(TrackingPointsService);

    const session = await sessions.start(
      assignment.driverId,
      assignment.requestId,
      {
        sessionId: randomUUID(),
        installationId: assignment.installationId,
        clientStartedAt: "2026-10-29T12:00:00.000Z",
      }
    );

    const fixes = Array.from({ length: 497 }, (_, sequence) => ({
      sequence,
      clientCapturedAt: "2026-10-29T12:00:00.000Z",
      latitude: sequence / 1000,
      longitude: 0,
      accuracy: null,
    }));

    const input = {
      installationId: assignment.installationId,
      points: [
        ...fixes,
        fixes[0],
        { ...fixes[1], latitude: 1 },
        { ...fixes[0], sequence: 498, latitude: 91 },
      ],
    };

    // Count actual SQL statements, not repository calls or machine-dependent latency.
    await db.execute(
      sql`CREATE TABLE test_tracking_point_batches (id integer GENERATED ALWAYS AS IDENTITY)`
    );

    await db.execute(sql`CREATE FUNCTION test_count_tracking_point_batch() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN INSERT INTO test_tracking_point_batches DEFAULT VALUES; RETURN NULL; END $$`);

    await db.execute(sql`CREATE TRIGGER test_tracking_point_batch AFTER INSERT ON delivery_tracking_points
      FOR EACH STATEMENT EXECUTE FUNCTION test_count_tracking_point_batch()`);

    try {
      const result = await points.upload(
        assignment.driverId,
        session.id,
        input
      );

      expect(result.acknowledged).toEqual([
        ...Array.from({ length: 497 }, (_, i) => i),
        0,
      ]);

      expect(result.rejected).toEqual([
        { index: 498, sequence: 1, code: "sequence_conflict" },
        { index: 499, sequence: 498, code: "invalid_point" },
      ]);

      expect(await db.select().from(deliveryTrackingPoints)).toHaveLength(497);

      const writes = await db.execute(
        sql`SELECT count(*)::int AS total FROM test_tracking_point_batches`
      );

      expect(writes.rows).toEqual([{ total: 1 }]);

      expect(
        await points.upload(assignment.driverId, session.id, input)
      ).toEqual(result);

      const replayWrites = await db.execute(
        sql`SELECT count(*)::int AS total FROM test_tracking_point_batches`
      );

      expect(replayWrites.rows).toEqual([{ total: 1 }]);
    } finally {
      await db.execute(
        sql`DROP TRIGGER test_tracking_point_batch ON delivery_tracking_points`
      );

      await db.execute(sql`DROP FUNCTION test_count_tracking_point_batch()`);
      await db.execute(sql`DROP TABLE test_tracking_point_batches`);
    }
  });

  it("rejects recovery with a local timestamp at the service boundary without closing the session", async () => {
    const assignment = await createTrackingAssignment();
    const sessions = moduleRef.get(TrackingSessionsService);

    const session = await sessions.start(
      assignment.driverId,
      assignment.requestId,
      {
        sessionId: randomUUID(),
        installationId: assignment.installationId,
        clientStartedAt: "2026-10-29T12:00:00.000Z",
      }
    );

    // Extra runtime properties must not bypass domain command validation.
    const invalidRecovery = {
      commandId: randomUUID(),
      installationId: randomUUID(),
      reason: "device_recovery" as const,
      clientStoppedAt: "2026-10-29T12:00:00.000Z",
    };

    await expect(
      sessions.stop(assignment.driverId, session.id, invalidRecovery)
    ).rejects.toMatchObject({ status: 400 });

    const [stored] = await db
      .select()
      .from(deliveryTrackingSessions)
      .where(eq(deliveryTrackingSessions.id, session.id));

    expect(stored?.endedAt).toBeNull();
  });
});
