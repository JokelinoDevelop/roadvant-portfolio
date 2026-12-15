import { Injectable } from "@nestjs/common";

import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";

import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DeliveryTransactionsService } from "../delivery/delivery-transactions.service";
import { DriverAssignmentNotFoundException } from "../driver-requests/driver-requests.exceptions";
import { DeliveryMessagesService } from "../messages/delivery-messages.service";
import type { TrackingCommandIdentity } from "../tracking/tracking-commands.repository";
import { TrackingCommandsService } from "../tracking/tracking-commands.service";
import { TrackingSessionsRepository } from "../tracking/tracking-sessions.repository";
import {
  CheckInClosedException,
  CheckInNotFoundException,
  CheckInWriteReturnedNoRowError,
} from "./delivery-check-ins.exceptions";
import { DeliveryCheckInsRepository } from "./delivery-check-ins.repository";
import type { AnswerCheckIn } from "./dto/check-in.dto";

/**
 * The driver's side of check-ins, keyed by their assignment: the one waiting
 * for them, and their answer. Another driver's assignment or check-in is a
 * 404. Answers are replayable commands (`executeOrReplay`), so a retried
 * answer from an offline phone records once.
 */
@Injectable()
export class DriverCheckInsService {
  constructor(
    private readonly checkIns: DeliveryCheckInsRepository,
    private readonly assignments: TrackingSessionsRepository,
    private readonly transactions: DeliveryTransactionsService,
    private readonly commands: TrackingCommandsService,
    private readonly activity: ActivityWriterRepository,
    private readonly outbox: OutboxWriter,
    private readonly messages: DeliveryMessagesService
  ) {}

  /** The check-in waiting for the driver's reply, if any. */
  async findOpen(driverId: string, requestId: string) {
    await this.requireOwnedAssignment(driverId, requestId);

    return {
      checkIn:
        (await this.checkIns.findOpenForAssignment(requestId, new Date())) ??
        null,
    };
  }

  /**
   * Records the driver's answer, tells the organization, and posts a note to
   * the delivery's chat. A replay returns the check-in as it is now.
   */
  async answer(
    driverId: string,
    requestId: string,
    checkInId: string,
    input: AnswerCheckIn
  ) {
    const assignmentBeforeLock = await this.requireOwnedAssignment(
      driverId,
      requestId
    );

    const identity: TrackingCommandIdentity = {
      actorId: driverId,
      commandId: input.commandId,
      operation: "driver.check_in_answer",
      subjectId: checkInId,
      payload: {
        requestId,
        answer: input.answer,
        delayMinutes: input.delayMinutes,
        note: input.note,
        position: input.position,
      },
    };

    // The callback runs only after the driver and delivery locks are held.
    await this.transactions.withLockedDelivery(
      assignmentBeforeLock.delivery.id,
      [driverId],
      async () => {
        await this.requireOwnedAssignment(driverId, requestId);

        // Only a new command records the answer; a retry replays its outcome.
        return this.commands.executeOrReplay(identity, () =>
          this.recordAnswer(driverId, requestId, checkInId, input)
        );
      }
    );

    const checkIn = await this.checkIns.findForAssignment(requestId, checkInId);

    if (!checkIn) {
      throw new CheckInNotFoundException();
    }

    return checkIn;
  }

  private async requireOwnedAssignment(driverId: string, requestId: string) {
    const ownedAssignment = await this.assignments.findAssignment(requestId);

    if (ownedAssignment?.assignment.matchedUserId !== driverId) {
      throw new DriverAssignmentNotFoundException();
    }

    return ownedAssignment;
  }

  private async recordAnswer(
    driverId: string,
    requestId: string,
    checkInId: string,
    input: AnswerCheckIn
  ) {
    const now = new Date();
    const found = await this.checkIns.findWithStanding(checkInId);

    if (found?.checkIn.requestId !== requestId) {
      throw new CheckInNotFoundException();
    }

    const { checkIn } = found;

    assertAnswerable(found, now);

    const answered = await this.checkIns.answer(checkIn.id, {
      answeredAt: now,
      answer: input.answer,
      delayMinutes: input.delayMinutes,
      note: input.note,
      answerLatitude: input.position?.latitude ?? null,
      answerLongitude: input.position?.longitude ?? null,
    });

    if (!answered) {
      throw new CheckInWriteReturnedNoRowError();
    }

    await this.activity.append({
      id: `check-in:${checkIn.id}:answered`,
      deliveryId: checkIn.deliveryId,
      actorId: driverId,
      occurredAt: now,
      details: {
        kind: "check_in",
        checkInId: checkIn.id,
        action: "answered",
        trigger: checkIn.trigger,
        answer: input.answer,
        delayMinutes: input.delayMinutes,
      },
    });

    // Notifications decide who is told, after commit.
    await this.outbox.add(OUTBOX_TOPICS.checkInAnswered, checkIn.deliveryId, {
      version: 1,
      deliveryId: checkIn.deliveryId,
      checkInId: checkIn.id,
      actorId: driverId,
    });

    // The note joins the chat as an ordinary message, so the conversation stays in one place.
    if (input.note) {
      await this.messages.sendAsDriver(driverId, requestId, {
        body: input.note,
      });
    }

    return { checkInId: checkIn.id };
  }
}

/** An answer needs a check-in that is open, inside its reply window, and still asking this driver. */
function assertAnswerable(
  found: NonNullable<
    Awaited<ReturnType<DeliveryCheckInsRepository["findWithStanding"]>>
  >,
  now: Date
) {
  const { checkIn, stillAsking } = found;

  if (checkIn.state !== "open") {
    throw new CheckInClosedException(checkIn.state);
  }

  if (!stillAsking) {
    throw new CheckInClosedException("voided");
  }

  if (checkIn.expiresAt <= now) {
    throw new CheckInClosedException("expired");
  }
}
