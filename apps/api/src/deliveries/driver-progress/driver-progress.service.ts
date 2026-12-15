import { Injectable } from "@nestjs/common";

import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DeliveriesService } from "../delivery/deliveries.service";
import { DeliveryTransactionsService } from "../delivery/delivery-transactions.service";
import {
  DriverAssignmentNotActionableException,
  DriverAssignmentNotFoundException,
  DriverAssignmentNotStartedException,
} from "../driver-requests/driver-requests.exceptions";
import { DriverRequestsRepository } from "../driver-requests/driver-requests.repository";
import { DriverCancellationEmailRepository } from "../email/driver-cancellation-email.repository";
import { MilestonesService } from "../stops/milestones.service";
import { TrackingClosureService } from "../tracking/tracking-closure.service";
import type { TrackingCommandIdentity } from "../tracking/tracking-commands.repository";
import { TrackingCommandsService } from "../tracking/tracking-commands.service";
import { TrackingSessionsRepository } from "../tracking/tracking-sessions.repository";
import { driverProgressResponseSchema } from "./driver-progress.schema";
import type { DriverCommand } from "./driver-progress.schema";

type OwnedAssignment = NonNullable<
  Awaited<ReturnType<TrackingSessionsRepository["findAssignment"]>>
>;

@Injectable()
export class DriverProgressService {
  constructor(
    private readonly assignments: TrackingSessionsRepository,
    private readonly transactions: DeliveryTransactionsService,
    private readonly commands: TrackingCommandsService,
    private readonly milestones: MilestonesService,
    private readonly deliveries: DeliveriesService,
    private readonly requests: DriverRequestsRepository,
    private readonly trackingClosure: TrackingClosureService,
    private readonly activity: ActivityWriterRepository,
    private readonly cancellationEmails: DriverCancellationEmailRepository
  ) {}

  arrival(
    driverId: string,
    requestId: string,
    stopId: string,
    input: DriverCommand
  ) {
    return this.executeProgressCommand(
      driverId,
      requestId,
      "arrival",
      input,
      { stopId },
      (ownedAssignment) =>
        this.recordStopMilestone(ownedAssignment, driverId, stopId, "arrival")
    );
  }

  departure(
    driverId: string,
    requestId: string,
    stopId: string,
    input: DriverCommand
  ) {
    return this.executeProgressCommand(
      driverId,
      requestId,
      "departure",
      input,
      { stopId },
      (ownedAssignment) =>
        this.recordStopMilestone(ownedAssignment, driverId, stopId, "departure")
    );
  }

  /** Complete the delivery and record driver activity as one replayable command. */
  complete(driverId: string, requestId: string, input: DriverCommand) {
    return this.executeProgressCommand(
      driverId,
      requestId,
      "complete",
      input,
      {},
      (ownedAssignment) =>
        this.completeDelivery(ownedAssignment, driverId, requestId)
    );
  }

  /**
   * Release the driver's assignment and queue broker notification atomically.
   * The delivery returns to awaiting a driver; this does not cancel the delivery.
   */
  cancel(driverId: string, requestId: string, input: DriverCommand) {
    return this.executeProgressCommand(
      driverId,
      requestId,
      "cancel",
      input,
      {},
      (ownedAssignment) =>
        this.cancelAssignment(ownedAssignment, driverId, requestId)
    );
  }

  private requireStartedAssignment({ assignment }: OwnedAssignment) {
    if (!assignment.startedAt) {
      throw new DriverAssignmentNotStartedException();
    }
  }

  private async requireOwnedAssignment(driverId: string, requestId: string) {
    const ownedAssignment = await this.assignments.findAssignment(requestId);

    if (
      !ownedAssignment ||
      ownedAssignment.assignment.matchedUserId !== driverId
    ) {
      throw new DriverAssignmentNotFoundException();
    }

    return ownedAssignment;
  }

  /**
   * Lock the delivery, recheck ownership, and apply or replay a driver command.
   * Eligibility is checked only for new commands so original owners can replay
   * committed outcomes after release. Activity and email intents commit with it.
   */
  private async executeProgressCommand(
    driverId: string,
    requestId: string,
    action: "arrival" | "departure" | "complete" | "cancel",
    input: DriverCommand,
    payload: { stopId: string } | Record<string, never>,
    applyCommand: (ownedAssignment: OwnedAssignment) => Promise<void>
  ) {
    const assignmentBeforeLock = await this.requireOwnedAssignment(
      driverId,
      requestId
    );

    const commandIdentity: TrackingCommandIdentity = {
      actorId: driverId,
      commandId: input.commandId,
      operation: `driver.${action}`,
      subjectId: requestId,
      payload,
    };

    // The callback runs only after driver/delivery locks have been acquired.
    const response = await this.transactions.withLockedDelivery(
      assignmentBeforeLock.delivery.id,
      [driverId],
      () => this.executeLockedCommand(commandIdentity, applyCommand)
    );

    // An arrival or departure records its next-stop work in the outbox, in
    // the milestone's own transaction (MilestonesService).
    return response;
  }

  /** Recheck ownership under the lock before replaying or applying the command. */
  private async executeLockedCommand(
    identity: TrackingCommandIdentity,
    applyCommand: (ownedAssignment: OwnedAssignment) => Promise<void>
  ) {
    const ownedAssignment = await this.requireOwnedAssignment(
      identity.actorId,
      identity.subjectId
    );

    // Only a new command runs eligibility checks and business writes.
    const commandOutcome = await this.commands.executeOrReplay(identity, () =>
      this.applyNewProgressCommand(
        identity.subjectId,
        ownedAssignment,
        applyCommand
      )
    );

    return driverProgressResponseSchema.parse(commandOutcome);
  }

  /** Apply a new, actionable command; committed retries never enter this method. */
  private async applyNewProgressCommand(
    requestId: string,
    ownedAssignment: OwnedAssignment,
    applyCommand: (ownedAssignment: OwnedAssignment) => Promise<void>
  ) {
    if (
      ownedAssignment.assignment.state !== "accepted" ||
      ownedAssignment.delivery.status !== "active"
    ) {
      throw new DriverAssignmentNotActionableException();
    }

    await applyCommand(ownedAssignment);

    return { requestId, deliveryId: ownedAssignment.delivery.id };
  }

  private async recordStopMilestone(
    ownedAssignment: OwnedAssignment,
    driverId: string,
    stopId: string,
    milestone: "arrival" | "departure"
  ): Promise<void> {
    this.requireStartedAssignment(ownedAssignment);

    await this.milestones.recordDriver(
      ownedAssignment.delivery.organizationId,
      ownedAssignment.delivery.id,
      stopId,
      milestone,
      driverId
    );
  }

  private async completeDelivery(
    ownedAssignment: OwnedAssignment,
    driverId: string,
    requestId: string
  ): Promise<void> {
    this.requireStartedAssignment(ownedAssignment);

    await this.deliveries.complete(
      ownedAssignment.delivery.organizationId,
      ownedAssignment.delivery.id,
      driverId
    );

    await this.activity.append({
      id: `driver:${requestId}:completed`,
      deliveryId: ownedAssignment.delivery.id,
      actorId: driverId,
      occurredAt: new Date(),
      details: { kind: "driver_progress", requestId, action: "completed" },
    });
  }

  private async cancelAssignment(
    { assignment, delivery }: OwnedAssignment,
    driverId: string,
    requestId: string
  ): Promise<void> {
    const cancelledAt = new Date();
    await this.requests.cancel(requestId, driverId, cancelledAt);

    await this.requests.updateDeliveryStatus(delivery.id, "awaiting_driver");

    await this.trackingClosure.closeDelivery(
      delivery.id,
      "driver_cancellation",
      driverId,
      cancelledAt
    );

    await this.activity.append({
      id: `driver:${requestId}:cancelled`,
      deliveryId: delivery.id,
      actorId: driverId,
      occurredAt: cancelledAt,
      details: { kind: "driver_progress", requestId, action: "cancelled" },
    });

    await this.cancellationEmails.recordCancellationEmail(
      requestId,
      assignment.senderId,
      cancelledAt
    );
  }
}

export {
  driverCommandSchema,
  driverProgressResponseSchema,
} from "./driver-progress.schema";
