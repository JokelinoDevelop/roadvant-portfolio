import { Injectable } from "@nestjs/common";

import { isUniqueViolation } from "@/common/database/errors";
import type { DeliveryTrackingSession } from "@/core/database/schemas";

import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DeliveryTransactionsService } from "../delivery/delivery-transactions.service";
import {
  DriverAssignmentNotActionableException,
  DriverAssignmentNotFoundException,
} from "../driver-requests/driver-requests.exceptions";
import { TrackingClosureService } from "./tracking-closure.service";
import { TrackingCommandsService } from "./tracking-commands.service";
import type {
  StartTrackingInput,
  StopTrackingCommand,
  TrackingSessionResponse,
} from "./tracking-session.schema";
import {
  trackingSessionSchema,
  stopTrackingCommandSchema,
} from "./tracking-session.schema";
import { TrackingSessionsRepository } from "./tracking-sessions.repository";
import { normalizeTrackingStop } from "./tracking-time";
import {
  DriverAlreadyTrackingException,
  InvalidTrackingStopCommandException,
  TrackingSessionConflictException,
  TrackingSessionIdUnavailableException,
  TrackingSessionNotFoundException,
  TrackingStopInstallationMismatchException,
} from "./tracking.exceptions";

function toTrackingSessionResponse(
  session: DeliveryTrackingSession
): TrackingSessionResponse {
  return trackingSessionSchema.parse({
    ...session,
    serverStartedAt: session.serverStartedAt.toISOString(),
    clientStartedAt: session.clientStartedAt.toISOString(),
    endedAt: session.endedAt?.toISOString() ?? null,
    clientStoppedAt: session.clientStoppedAt?.toISOString() ?? null,
  });
}

@Injectable()
export class TrackingSessionsService {
  constructor(
    private readonly sessions: TrackingSessionsRepository,
    private readonly transactions: DeliveryTransactionsService,
    private readonly commands: TrackingCommandsService,
    private readonly activity: ActivityWriterRepository,
    private readonly closure: TrackingClosureService
  ) {}

  async current(driverId: string) {
    const session = await this.sessions.findOpenForDriver(driverId);

    return { session: session ? toTrackingSessionResponse(session) : null };
  }

  async get(driverId: string, sessionId: string) {
    return toTrackingSessionResponse(
      await this.requireOwnedSession(driverId, sessionId)
    );
  }

  private async requireOwnedSession(driverId: string, sessionId: string) {
    const session = await this.sessions.findById(sessionId);

    if (!session || session.driverId !== driverId) {
      throw new TrackingSessionNotFoundException();
    }

    return session;
  }

  /**
   * Start tracking with driver/delivery locks and durable replay by session UUID.
   * Replays bypass current assignment eligibility; uniqueness conflicts are
   * translated after rollback so a failed start leaves no partial state.
   */
  async start(driverId: string, requestId: string, input: StartTrackingInput) {
    const assignmentBeforeLock = await this.sessions.findAssignment(requestId);

    if (
      !assignmentBeforeLock ||
      assignmentBeforeLock.assignment.matchedUserId !== driverId
    ) {
      throw new DriverAssignmentNotFoundException();
    }

    try {
      return await this.transactions.withLockedDelivery(
        assignmentBeforeLock.delivery.id,
        [driverId],
        async () => {
          // UUID is both the durable start-command identity and the session identity.
          const commandOutcome = await this.commands.executeOrReplay(
            {
              actorId: driverId,
              commandId: input.sessionId,
              operation: "tracking.start",
              subjectId: requestId,
              payload: input,
            },
            () => this.startSession(driverId, requestId, input)
          );

          return trackingSessionSchema.parse(commandOutcome);
        }
      );
    } catch (error) {
      // Different actors can race on a client UUID while holding disjoint
      // driver/delivery locks. Translate only after the transaction rolls back.
      if (
        isUniqueViolation(error, "delivery_tracking_sessions_pkey") ||
        isUniqueViolation(error, "tracking_sessions_one_open_per_driver_uidx")
      ) {
        throw new TrackingSessionConflictException();
      }

      throw error;
    }
  }

  /** Stop tracking atomically, replaying committed outcomes by command UUID. */
  async stop(driverId: string, sessionId: string, input: StopTrackingCommand) {
    const parsedCommand = stopTrackingCommandSchema.safeParse(input);

    if (!parsedCommand.success) {
      throw new InvalidTrackingStopCommandException();
    }

    const command = parsedCommand.data;

    const sessionBeforeLock = await this.requireOwnedSession(
      driverId,
      sessionId
    );

    return this.transactions.withLockedDelivery(
      sessionBeforeLock.deliveryId,
      [driverId],
      async () => {
        const commandOutcome = await this.commands.executeOrReplay(
          {
            actorId: driverId,
            commandId: command.commandId,
            operation: "tracking.stop",
            subjectId: sessionId,
            payload: command,
          },
          () => this.stopSession(driverId, sessionId, command)
        );

        return trackingSessionSchema.parse(commandOutcome);
      }
    );
  }

  /** Create a new session and start activity inside the locked, claimed command. */
  private async startSession(
    driverId: string,
    requestId: string,
    input: StartTrackingInput
  ): Promise<TrackingSessionResponse> {
    const assignment = await this.sessions.findAssignment(requestId);

    if (!assignment || assignment.assignment.matchedUserId !== driverId) {
      throw new DriverAssignmentNotFoundException();
    }

    if (
      assignment.assignment.state !== "accepted" ||
      assignment.delivery.status !== "active"
    ) {
      throw new DriverAssignmentNotActionableException();
    }

    if (await this.sessions.findOpenForDriver(driverId)) {
      throw new DriverAlreadyTrackingException();
    }

    if (await this.sessions.findById(input.sessionId)) {
      throw new TrackingSessionIdUnavailableException();
    }

    const startedAt = new Date();

    const session = await this.sessions.insert({
      id: input.sessionId,
      deliveryId: assignment.delivery.id,
      organizationId: assignment.delivery.organizationId,
      requestId,
      driverId,
      installationId: input.installationId,
      serverStartedAt: startedAt,
      clientStartedAt: new Date(input.clientStartedAt),
    });

    await this.sessions.markAssignmentStarted(requestId, startedAt);

    await this.activity.append({
      id: `tracking:${session.id}:started`,
      deliveryId: assignment.delivery.id,
      actorId: driverId,
      occurredAt: startedAt,
      details: {
        kind: "tracking",
        requestId,
        sessionId: session.id,
        action: "started",
        reason: null,
      },
    });

    return toTrackingSessionResponse(session);
  }

  /**
   * Close or tighten a session cutoff inside the locked, claimed command.
   * Device recovery uses server time; normal stops require the original device.
   * Retain the first end reason and emit end activity only on the first close.
   */
  private async stopSession(
    driverId: string,
    sessionId: string,
    command: StopTrackingCommand
  ): Promise<TrackingSessionResponse> {
    const session = await this.requireOwnedSession(driverId, sessionId);
    const receivedAt = new Date();
    const isDeviceRecovery = command.reason === "device_recovery";

    if (
      !isDeviceRecovery &&
      session.installationId !== command.installationId
    ) {
      throw new TrackingStopInstallationMismatchException();
    }

    const stopCutoff = isDeviceRecovery
      ? receivedAt
      : normalizeTrackingStop(session, command.clientStoppedAt, receivedAt);

    const endedAt = new Date(
      Math.min(session.endedAt?.getTime() ?? Infinity, stopCutoff.getTime())
    );

    const clientStoppedAt = isDeviceRecovery
      ? session.clientStoppedAt
      : new Date(
          Math.min(
            session.clientStoppedAt?.getTime() ?? Infinity,
            new Date(command.clientStoppedAt).getTime()
          )
        );

    const closedSession = await this.sessions.close(session.id, {
      endedAt,
      clientStoppedAt,
      endReason: session.endReason ?? command.reason,
      stopReceivedAt: session.stopReceivedAt ?? receivedAt,
    });

    if (!session.endedAt) {
      await this.closure.recordEnd(closedSession, driverId, receivedAt);
    }

    return toTrackingSessionResponse(closedSession);
  }
}

// Public service contracts used by HTTP adapters; implementation schemas stay
// delivery-owned and services do not depend on driver transport DTOs.
export {
  startTrackingSchema,
  stopTrackingCommandSchema,
  stopTrackingInputSchema,
  trackingSessionSchema,
} from "./tracking-session.schema";
