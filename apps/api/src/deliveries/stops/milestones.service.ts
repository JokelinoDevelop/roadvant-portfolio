import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import { sameInstant } from "@/common/utils/date";
import type {
  Delivery,
  DeliveryStop,
  StopMilestoneHistory,
} from "@/core/database/schemas";
import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";

import { DetentionService } from "../accessorials/detention/detention.service";
import { milestoneActivityId, stopLabelFor } from "../activity/activity-event";
import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DeliveryActivityKind, StopMilestoneType } from "../delivery.enums";
import { DeliveriesRepository } from "../delivery/deliveries.repository";
import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import { canRecordStopProgress } from "../delivery/delivery.policy";
import { StopWarningsService } from "../geofencing/stop-warnings.service";
import { MilestonesRepository } from "./milestones.repository";
import type { MilestoneWrite } from "./milestones.repository";
import {
  DeliveryMilestonesCannotBeChangedException,
  StopNotFoundException,
  DepartureBeforeArrivalException,
  ArrivalAfterDepartureException,
  StopMilestoneAlreadyRecordedException,
  StopArrivalRequiredBeforeDepartureException,
} from "./stops.exceptions";

function recordedMilestone(
  stop: Pick<
    DeliveryStop,
    "arrivedAt" | "departedAt" | "arrivalSource" | "departureSource"
  >,
  type: StopMilestoneHistory["milestone"]
) {
  return type === StopMilestoneType.Arrival
    ? { value: stop.arrivedAt, source: stop.arrivalSource }
    : { value: stop.departedAt, source: stop.departureSource };
}

@Injectable()
export class MilestonesService {
  constructor(
    private readonly deliveriesRepository: DeliveriesRepository,
    private readonly milestonesRepository: MilestonesRepository,
    private readonly activityWriter: ActivityWriterRepository,
    private readonly detention: DetentionService,
    private readonly warnings: StopWarningsService,
    private readonly outbox: OutboxWriter
  ) {}

  async recordDriver(
    organizationId: string,
    deliveryId: string,
    stopId: string,
    type: StopMilestoneHistory["milestone"],
    actorId: string
  ) {
    const stop = await this.milestonesRepository.findStopForUpdate(
      deliveryId,
      stopId
    );

    if (!stop) {
      throw new StopNotFoundException();
    }

    const recorded = recordedMilestone(stop, type);

    if (recorded.value !== null) {
      // A tap after detection confirms the detected time; after a person's entry it is rejected.
      if (recorded.source !== "detected") {
        throw new StopMilestoneAlreadyRecordedException();
      }

      await this.milestonesRepository.confirmMilestone(
        stopId,
        type,
        recorded.value,
        actorId
      );

      return deliveryId;
    }

    if (type === StopMilestoneType.Departure && !stop.arrivedAt) {
      throw new StopArrivalRequiredBeforeDepartureException();
    }

    return this.apply(
      organizationId,
      deliveryId,
      stopId,
      type,
      new Date().toISOString(),
      actorId,
      { source: "driver" }
    );
  }

  /** A broker sets, corrects or clears a time; detected times are corrected the same way. */
  set(
    organizationId: string,
    deliveryId: string,
    stopId: string,
    type: StopMilestoneHistory["milestone"],
    value: string | null,
    actorId: string
  ): Promise<string> {
    return this.apply(
      organizationId,
      deliveryId,
      stopId,
      type,
      value,
      actorId,
      {
        source: "broker",
      }
    );
  }

  /**
   * Records a time detected from a geofence visit, with every consequence of
   * a tapped one. Called by the geofence consequences inside the evaluator's
   * locked transaction; rechecks under the stop lock that the milestone is
   * still empty, so a person's entry is never overwritten.
   * @returns whether the time was recorded.
   */
  @Transactional()
  async recordDetected(
    organizationId: string,
    deliveryId: string,
    stopId: string,
    type: StopMilestoneHistory["milestone"],
    detection: { at: Date; visitId: string; actorId: string }
  ): Promise<boolean> {
    const stop = await this.milestonesRepository.findStopForUpdate(
      deliveryId,
      stopId
    );

    if (!stop || recordedMilestone(stop, type).value !== null) {
      return false;
    }

    if (type === StopMilestoneType.Departure && !stop.arrivedAt) {
      return false;
    }

    // A person who cleared the time decided it is unknown; that is their entry too.
    if (await this.milestonesRepository.wasClearedByPerson(stopId, type)) {
      return false;
    }

    await this.apply(
      organizationId,
      deliveryId,
      stopId,
      type,
      detection.at.toISOString(),
      detection.actorId,
      { source: "detected", visitId: detection.visitId }
    );

    return true;
  }

  /** The single milestone write path: stop time, history, activity, notification, detention. */
  @Transactional()
  private async apply(
    organizationId: string,
    deliveryId: string,
    stopId: string,
    type: StopMilestoneHistory["milestone"],
    value: string | null,
    actorId: string,
    write: MilestoneWrite
  ): Promise<string> {
    const delivery = await this.deliveriesRepository.findByIdForUpdate(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    if (!canRecordStopProgress(delivery.status)) {
      throw new DeliveryMilestonesCannotBeChangedException();
    }

    const stop = await this.milestonesRepository.findStopForUpdate(
      deliveryId,
      stopId
    );

    if (!stop) {
      throw new StopNotFoundException();
    }

    const oldValue =
      type === StopMilestoneType.Arrival ? stop.arrivedAt : stop.departedAt;

    const newValue = value ? new Date(value) : null;

    if (sameInstant(oldValue, newValue)) {
      return deliveryId;
    }

    if (
      type === StopMilestoneType.Departure &&
      newValue &&
      stop.arrivedAt &&
      newValue < stop.arrivedAt
    ) {
      throw new DepartureBeforeArrivalException();
    }

    if (
      type === StopMilestoneType.Arrival &&
      stop.departedAt &&
      (!newValue || newValue > stop.departedAt)
    ) {
      throw new ArrivalAfterDepartureException();
    }

    const correction =
      oldValue !== null ||
      (await this.milestonesRepository.hasHistory(stopId, type));

    const history = await this.milestonesRepository.setMilestone(
      stopId,
      type,
      oldValue,
      newValue,
      actorId,
      correction,
      write
    );

    await this.activityWriter.append({
      id: milestoneActivityId(history.id),
      deliveryId,
      occurredAt: history.occurredAt,
      actorId,
      details: {
        kind: DeliveryActivityKind.Milestone,
        stopId,
        stopLabel: stopLabelFor(stop),
        milestone: type,
        oldValue: oldValue?.toISOString() ?? null,
        newValue: newValue?.toISOString() ?? null,
        source: write.source,
      },
    });

    await this.recordFirstArrival(
      { type, oldValue, newValue },
      delivery,
      stop,
      actorId
    );

    await this.checkWarnings(
      { type, oldValue, newValue },
      delivery,
      stop,
      actorId,
      write
    );

    // Detention follows the timestamps it is derived from, in this transaction.
    await this.detention.syncStop(delivery, stopId, actorId);

    await this.milestonesRepository.touchDelivery(deliveryId);

    // After commit: a new next stop needs its route, ETA and geofence replay.
    await this.outbox.add(OUTBOX_TOPICS.deliveryNextStopChanged, deliveryId, {
      version: 1,
      deliveryId,
    });

    return deliveryId;
  }

  /**
   * Geofence warnings that follow an arrival: a driver's first tap is
   * checked against the truck's position; a broker's arrival settles an
   * earlier warning.
   */
  private async checkWarnings(
    change: {
      type: StopMilestoneHistory["milestone"];
      oldValue: Date | null;
      newValue: Date | null;
    },
    delivery: Pick<Delivery, "id" | "organizationId" | "loadNumber">,
    stop: Pick<DeliveryStop, "id" | "locationName" | "position">,
    actorId: string,
    write: MilestoneWrite
  ) {
    if (change.type !== StopMilestoneType.Arrival) {
      return;
    }

    if (write.source === "broker") {
      await this.warnings.clearArrivalFar(stop.id);

      return;
    }

    if (
      write.source === "driver" &&
      change.oldValue === null &&
      change.newValue
    ) {
      await this.warnings.checkArrivalTap(
        delivery,
        stop,
        change.newValue,
        actorId
      );
    }
  }

  /**
   * Records the fact that an arrival was recorded where there was none; the
   * notification's dedupe key keeps it to once per stop, even if an arrival is
   * cleared and recorded again.
   */
  private async recordFirstArrival(
    change: {
      type: StopMilestoneHistory["milestone"];
      oldValue: Date | null;
      newValue: Date | null;
    },
    delivery: Pick<Delivery, "id">,
    stop: Pick<DeliveryStop, "id">,
    actorId: string
  ) {
    if (
      change.type !== StopMilestoneType.Arrival ||
      change.oldValue !== null ||
      change.newValue === null
    ) {
      return;
    }

    // Notifications decide who is told, after commit.
    await this.outbox.add(OUTBOX_TOPICS.stopArrived, delivery.id, {
      version: 1,
      deliveryId: delivery.id,
      stopId: stop.id,
      actorId,
    });
  }
}
