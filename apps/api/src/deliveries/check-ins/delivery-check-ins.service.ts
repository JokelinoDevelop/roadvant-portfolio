import { Injectable, Logger } from "@nestjs/common";
import type { CheckInTrigger } from "@roadvant/shared/check-ins";

import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";

import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DeliveryTransactionsService } from "../delivery/delivery-transactions.service";
import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import {
  allowsAutomaticCheckIn,
  CHECK_IN_THRESHOLDS,
  manualCheckInBlocker,
} from "./check-in.rules";
import type { CheckInContext } from "./check-in.rules";
import {
  CheckInAlreadyOpenException,
  CheckInNoDriverOnTheRoadException,
  CheckInWriteReturnedNoRowError,
} from "./delivery-check-ins.exceptions";
import { DeliveryCheckInsRepository } from "./delivery-check-ins.repository";

type FoundDelivery = NonNullable<
  Awaited<ReturnType<DeliveryCheckInsRepository["findDelivery"]>>
>;

/** Check-ins whose end is decided per scan; the rest wait for the next one. */
const ENDING_BATCH_SIZE = 100;

/**
 * Asks the driver of a delivery "where are you?" (a check-in) and ends the
 * check-ins nobody answered. Every write runs under the delivery lock
 * (`withLockedDelivery`), rechecking the rules there; the driver's push is
 * recorded in the outbox with the write and sent after commit. An open check-in that no longer asks the current driver of an
 * active load is voided where it is found (before asking again, and by the
 * scan), so lifecycle changes need not know about check-ins.
 */
@Injectable()
export class DeliveryCheckInsService {
  private readonly logger = new Logger(DeliveryCheckInsService.name);

  constructor(
    private readonly checkIns: DeliveryCheckInsRepository,
    private readonly transactions: DeliveryTransactionsService,
    private readonly activity: ActivityWriterRepository,
    private readonly outbox: OutboxWriter
  ) {}

  /** A dispatcher asks the driver. Another organization's delivery is a 404. */
  async requestManual(
    organizationId: string,
    deliveryId: string,
    requestedByUserId: string
  ) {
    if (!(await this.checkIns.findDelivery(deliveryId, organizationId))) {
      throw new DeliveryNotFoundException();
    }

    // The callback runs only once the delivery and its drivers are locked.
    const checkIn = await this.transactions.withLockedDelivery(
      deliveryId,
      [],
      () =>
        this.requestManualLocked(organizationId, deliveryId, requestedByUserId)
    );

    return checkIn;
  }

  /**
   * The attention scan asks when the rules allow (a late or silent load).
   * Returns whether it asked. Never throws: the scan goes on, and the next
   * one tries again.
   */
  async requestAutomatic(
    deliveryId: string,
    trigger: Exclude<CheckInTrigger, "manual">
  ) {
    try {
      // Most scans find the cap or an open check-in in the way; they take no lock.
      if (!(await this.mayAskAutomatically(deliveryId))) {
        return false;
      }

      const asked = await this.transactions.withLockedDelivery(
        deliveryId,
        [],
        () => this.requestAutomaticLocked(deliveryId, trigger)
      );

      return asked;
    } catch (error) {
      this.logger.error(
        `Could not request a check-in on delivery ${deliveryId}`,
        error instanceof Error ? error.stack : undefined
      );

      return false;
    }
  }

  /**
   * Ends open check-ins: one past its reply window expires and tells the
   * organization to call the driver (once, keyed by the check-in); one that
   * no longer asks anyone is voided. Never throws.
   */
  async closeEnding(now: Date) {
    const ending = await this.checkIns.findEnding(now, ENDING_BATCH_SIZE);

    for (const { id, deliveryId } of ending) {
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop -- One delivery lock at a time.
        await this.transactions.withLockedDelivery(deliveryId, [], () =>
          this.closeLocked(id, now)
        );
      } catch (error) {
        this.logger.error(
          `Could not close check-in ${id}`,
          error instanceof Error ? error.stack : undefined
        );
      }
    }
  }

  private async requestManualLocked(
    organizationId: string,
    deliveryId: string,
    requestedByUserId: string
  ) {
    const now = new Date();
    const found = await this.checkIns.findDelivery(deliveryId, organizationId);

    if (!found) {
      throw new DeliveryNotFoundException();
    }

    const blocker = manualCheckInBlocker(await this.lockedContext(found, now));

    if (blocker === "no_driver_on_the_road") {
      throw new CheckInNoDriverOnTheRoadException();
    }

    if (blocker === "already_open") {
      throw new CheckInAlreadyOpenException();
    }

    return this.create(found, now, { trigger: "manual", requestedByUserId });
  }

  private async requestAutomaticLocked(
    deliveryId: string,
    trigger: Exclude<CheckInTrigger, "manual">
  ) {
    const now = new Date();
    const found = await this.checkIns.findDelivery(deliveryId);

    if (
      !(
        found &&
        allowsAutomaticCheckIn(
          await this.lockedContext(found, now),
          now.getTime()
        )
      )
    ) {
      return false;
    }

    await this.create(found, now, { trigger, requestedByUserId: null });

    return true;
  }

  /**
   * A lock-free look at whether the scan could ask: an organization awaiting
   * deletion is read-only, and an open check-in counts whether or not it still
   * applies. The answer is rechecked under the lock.
   */
  private async mayAskAutomatically(deliveryId: string) {
    const found = await this.checkIns.findDelivery(deliveryId);

    if (!found || found.organizationLocked) {
      return false;
    }

    const open = await this.checkIns.findOpen(deliveryId);

    return allowsAutomaticCheckIn(
      await this.contextOf(found, open !== undefined),
      Date.now()
    );
  }

  /** What the rules read under the lock, after voiding an open check-in that no longer applies. */
  private async lockedContext(found: FoundDelivery, now: Date) {
    const open = await this.checkIns.findOpen(found.delivery.id);

    const stillApplies =
      open !== undefined &&
      found.delivery.status === "active" &&
      found.assignment?.id === open.requestId;

    if (open && !stillApplies) {
      await this.checkIns.close(open.id, "voided", now);
    }

    return this.contextOf(found, stillApplies);
  }

  private async contextOf(
    { delivery, assignment }: FoundDelivery,
    hasOpenCheckIn: boolean
  ): Promise<CheckInContext> {
    const history = await this.checkIns.findHistory(delivery.id);

    return {
      deliveryStatus: delivery.status,
      // An accepted assignment is always matched to the driver who accepted it.
      assignment: assignment?.matchedUserId
        ? { startedAt: assignment.startedAt }
        : null,
      hasOpenCheckIn,
      ...history,
    };
  }

  /** Writes the check-in, its activity entry and the driver's notification. */
  private async create(
    { delivery, assignment }: FoundDelivery,
    now: Date,
    requester:
      | { trigger: "manual"; requestedByUserId: string }
      | { trigger: Exclude<CheckInTrigger, "manual">; requestedByUserId: null }
  ) {
    // The rules allowed asking, so the load has a matched, started assignment.
    if (!assignment?.matchedUserId) {
      throw new CheckInNoDriverOnTheRoadException();
    }

    const checkIn = await this.checkIns.insert({
      organizationId: delivery.organizationId,
      deliveryId: delivery.id,
      requestId: assignment.id,
      driverId: assignment.matchedUserId,
      trigger: requester.trigger,
      requestedByUserId: requester.requestedByUserId,
      requestedAt: now,
      expiresAt: new Date(now.getTime() + CHECK_IN_THRESHOLDS.replyWindowMs),
    });

    if (!checkIn) {
      throw new CheckInWriteReturnedNoRowError();
    }

    await this.activity.append({
      id: `check-in:${checkIn.id}:requested`,
      deliveryId: delivery.id,
      actorId: requester.requestedByUserId,
      occurredAt: now,
      details: {
        kind: "check_in",
        checkInId: checkIn.id,
        action: "requested",
        trigger: checkIn.trigger,
        answer: null,
        delayMinutes: null,
      },
    });

    // Notifications tell the driver (with a push) after commit.
    await this.outbox.add(OUTBOX_TOPICS.checkInRequested, delivery.id, {
      version: 1,
      deliveryId: delivery.id,
      checkInId: checkIn.id,
      actorId: requester.requestedByUserId,
    });

    return checkIn;
  }

  private async closeLocked(id: string, now: Date) {
    const found = await this.checkIns.findWithStanding(id);

    if (!found || found.checkIn.state !== "open") {
      return;
    }

    const { checkIn } = found;

    if (!found.stillAsking) {
      await this.checkIns.close(id, "voided", now);

      return;
    }

    if (checkIn.expiresAt > now) {
      return;
    }

    await this.checkIns.close(id, "expired", now);

    await this.activity.append({
      id: `check-in:${id}:expired`,
      deliveryId: checkIn.deliveryId,
      actorId: null,
      occurredAt: now,
      details: {
        kind: "check_in",
        checkInId: id,
        action: "expired",
        trigger: checkIn.trigger,
        answer: null,
        delayMinutes: null,
      },
    });

    // Notifications decide who is told, after commit.
    await this.outbox.add(OUTBOX_TOPICS.checkInUnanswered, checkIn.deliveryId, {
      version: 1,
      deliveryId: checkIn.deliveryId,
      checkInId: id,
      actorId: null,
    });
  }
}
