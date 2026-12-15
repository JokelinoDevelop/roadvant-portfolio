import { Injectable } from "@nestjs/common";

import type {
  DeliveryTrackingPointInsert,
  DeliveryTrackingSession,
} from "@/core/database/schemas";

import { DeliveryTransactionsService } from "../delivery/delivery-transactions.service";
import { GeofenceEvaluationQueue } from "../geofencing/geofence-evaluation.queue";
import { RemainingDistanceQueue } from "../routing/remaining-distance.queue";
import type {
  TrackingPointInput,
  UploadTrackingPointsInput,
  TrackingUploadResult,
} from "./tracking-point.schema";
import {
  trackingPointSchema,
  trackingSequenceSchema,
} from "./tracking-point.schema";
import { TrackingPointsRepository } from "./tracking-points.repository";
import { TrackingSessionsRepository } from "./tracking-sessions.repository";
import { normalizeTrackingTime, trackingTimeRejection } from "./tracking-time";
import {
  TrackingSessionNotFoundException,
  TrackingUploadInstallationMismatchException,
} from "./tracking.exceptions";

type TrackingPointValues = Pick<
  DeliveryTrackingPointInsert,
  "clientCapturedAt" | "latitude" | "longitude" | "accuracy"
>;

function identicalPoint(
  stored: TrackingPointValues,
  point: TrackingPointInput
) {
  return (
    stored.clientCapturedAt.getTime() ===
      new Date(point.clientCapturedAt).getTime() &&
    stored.latitude === point.latitude &&
    stored.longitude === point.longitude &&
    stored.accuracy === point.accuracy
  );
}

@Injectable()
export class TrackingPointsService {
  constructor(
    private readonly sessions: TrackingSessionsRepository,
    private readonly points: TrackingPointsRepository,
    private readonly transactions: DeliveryTransactionsService,
    private readonly remainingDistance: RemainingDistanceQueue,
    private readonly geofenceEvaluation: GeofenceEvaluationQueue
  ) {}

  private async requireOwnedSession(
    driverId: string,
    sessionId: string
  ): Promise<DeliveryTrackingSession> {
    const session = await this.sessions.findById(sessionId);

    if (!session || session.driverId !== driverId) {
      throw new TrackingSessionNotFoundException();
    }

    return session;
  }

  /**
   * Points at or below the geofence cursor arrived after it moved past
   * them: mark the session for a replay. No query when none did.
   */
  private async markLateForGeofencing(
    session: DeliveryTrackingSession,
    inserted: readonly DeliveryTrackingPointInsert[]
  ) {
    const cursor = session.geofenceCursorSequence;

    if (cursor === null) {
      return;
    }

    const lateSequences = inserted
      .map((point) => point.sequence)
      .filter((sequence) => sequence <= cursor);

    if (lateSequences.length > 0) {
      await this.sessions.markGeofenceRewind(
        session.id,
        Math.min(...lateSequences)
      );
    }
  }

  async upload(
    driverId: string,
    sessionId: string,
    input: UploadTrackingPointsInput
  ): Promise<TrackingUploadResult> {
    const initial = await this.requireOwnedSession(driverId, sessionId);

    const upload = await this.transactions.withLockedDelivery(
      initial.deliveryId,
      [driverId],
      async () => {
        const session = await this.requireOwnedSession(driverId, sessionId);

        if (session.installationId !== input.installationId) {
          throw new TrackingUploadInstallationMismatchException();
        }

        const uploadResult: TrackingUploadResult = {
          acknowledged: [],
          rejected: [],
        };

        const sequences = input.points.flatMap((point) => {
          const parsed = trackingSequenceSchema.safeParse(point);

          return parsed.success ? [parsed.data.sequence] : [];
        });

        const existingPoints = await this.points.findBySequences(
          sessionId,
          sequences
        );

        const pending: DeliveryTrackingPointInsert[] = [];

        const stored = new Map<number, TrackingPointValues>(
          existingPoints.map((point) => [point.sequence, point] as const)
        );

        const receivedAt = new Date();

        for (const [index, raw] of input.points.entries()) {
          const parsed = trackingPointSchema.safeParse(raw);

          if (!parsed.success) {
            const identity = trackingSequenceSchema.safeParse(raw);
            const sequence = identity.success ? identity.data.sequence : null;

            uploadResult.rejected.push({
              index,
              sequence,
              code: "invalid_point",
            });

            continue;
          }

          const point = parsed.data;

          const capturedAt = normalizeTrackingTime(
            session,
            point.clientCapturedAt
          );

          const timeError = trackingTimeRejection(
            session,
            capturedAt,
            receivedAt
          );

          if (timeError) {
            uploadResult.rejected.push({
              index,
              sequence: point.sequence,
              code: timeError,
            });

            continue;
          }

          const existing = stored.get(point.sequence);

          if (existing && !identicalPoint(existing, point)) {
            uploadResult.rejected.push({
              index,
              sequence: point.sequence,
              code: "sequence_conflict",
            });

            continue;
          }

          if (!existing) {
            const candidate = {
              ...point,
              sessionId,
              capturedAt,
              receivedAt,
              clientCapturedAt: new Date(point.clientCapturedAt),
            };

            pending.push(candidate);
            stored.set(point.sequence, candidate);
          }

          uploadResult.acknowledged.push(point.sequence);
        }

        await this.points.insertBatch(pending);
        await this.markLateForGeofencing(session, pending);

        return { ...uploadResult, insertedPoints: pending.length };
      }
    );

    // After commit, so the jobs read the points just stored.
    if (upload.insertedPoints > 0) {
      await this.remainingDistance.scheduleAfterUpload(initial.deliveryId);
      await this.geofenceEvaluation.scheduleSession(sessionId);
    }

    return { acknowledged: upload.acknowledged, rejected: upload.rejected };
  }
}

export {
  uploadTrackingPointsSchema,
  trackingUploadResultSchema,
} from "./tracking-point.schema";
