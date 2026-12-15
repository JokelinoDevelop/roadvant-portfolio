import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq, sql } from "drizzle-orm";
import { vi } from "vitest";

import {
  deliveryTrackingCommands,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  driverRequests,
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
import { createTrackingAssignment, trackingGate } from "./tracking.fixtures";

describe("tracking ingestion lock protocol", () => {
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

  it("returns a deliberate conflict when another driver commits the same session UUID concurrently", async () => {
    const first = await createTrackingAssignment();
    const second = await createTrackingAssignment();
    const transactions = moduleRef.get(DeliveryTransactionsService);
    const commands = moduleRef.get(TrackingCommandsService);
    const repository = moduleRef.get(TrackingSessionsRepository);
    const sessions = moduleRef.get(TrackingSessionsService);
    const locked = trackingGate();
    const release = trackingGate();

    const committing = transactions.withLockedDelivery(
      first.deliveryId,
      [first.driverId],
      () =>
        commands.executeOrReplay(
          {
            actorId: first.driverId,
            commandId: first.id,
            operation: "tracking.start",
            subjectId: first.requestId,
            payload: { sessionId: first.id },
          },
          async () => {
            await repository.insert(first);
            locked.resolve();
            await release.promise;

            return { id: first.id };
          }
        )
    );

    await locked.promise;

    // The first UUID insert is invisible until commit; the second driver's
    // pre-insert lookup misses it, then its unique-index check waits for commit.
    const starting = sessions.start(second.driverId, second.requestId, {
      sessionId: first.id,
      installationId: second.installationId,
      clientStartedAt: second.clientStartedAt.toISOString(),
    });

    const outcome = Promise.allSettled([starting]);

    try {
      await vi.waitFor(async () => {
        const waiting = await db.execute(
          sql`SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE 'insert into "delivery_tracking_sessions"%'`
        );

        expect(waiting.rows.length).toBeGreaterThan(0);
      });
    } finally {
      release.resolve();
    }

    expect(await committing).toEqual({ id: first.id });
    const [result] = await outcome;

    expect(result).toMatchObject({
      status: "rejected",
      reason: { status: 409 },
    });

    expect(await db.select().from(deliveryTrackingSessions)).toHaveLength(1);
    expect(await db.select().from(deliveryTrackingCommands)).toHaveLength(1);

    const [unchanged] = await db
      .select()
      .from(driverRequests)
      .where(eq(driverRequests.id, second.requestId));

    expect(unchanged?.startedAt).toBeNull();
  });

  it("waits for a concurrent closure and rechecks its committed cutoff", async () => {
    const assignment = await createTrackingAssignment();
    const sessions = moduleRef.get(TrackingSessionsService);
    const points = moduleRef.get(TrackingPointsService);
    const transactions = moduleRef.get(DeliveryTransactionsService);
    const repository = moduleRef.get(TrackingSessionsRepository);

    const session = await sessions.start(
      assignment.driverId,
      assignment.requestId,
      {
        sessionId: randomUUID(),
        installationId: assignment.installationId,
        clientStartedAt: "2026-10-29T12:00:00.000Z",
      }
    );

    const locked = trackingGate();
    const release = trackingGate();

    const closing = transactions.withLockedDelivery(
      assignment.deliveryId,
      [assignment.driverId],
      async () => {
        locked.resolve();
        await release.promise;

        await repository.close(session.id, {
          endedAt: new Date(session.serverStartedAt),
          endReason: "broker_action",
          stopReceivedAt: new Date(),
        });
      }
    );

    await locked.promise;

    const uploading = points.upload(assignment.driverId, session.id, {
      installationId: assignment.installationId,
      points: [
        {
          sequence: 0,
          clientCapturedAt: "2026-10-29T12:00:00.000Z",
          latitude: 0,
          longitude: 0,
          accuracy: null,
        },
        {
          sequence: 1,
          clientCapturedAt: "2026-10-29T12:01:00.000Z",
          latitude: 0,
          longitude: 0,
          accuracy: null,
        },
      ],
    });

    try {
      await vi.waitFor(async () => {
        const waiting = await db.execute(
          sql`SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE '%users%for no key update%'`
        );

        expect(waiting.rows.length).toBeGreaterThan(0);
      });
    } finally {
      release.resolve();
    }

    await closing;

    expect(await uploading).toEqual({
      acknowledged: [0],
      rejected: [{ index: 1, sequence: 1, code: "after_cutoff" }],
    });

    expect(await db.select().from(deliveryTrackingPoints)).toHaveLength(1);
  });
});
