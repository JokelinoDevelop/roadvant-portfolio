import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { MAX_STOPS_PER_DELIVERY } from "@roadvant/shared/stop-limits";

import { sameInstant } from "@/common/utils/date";
import type { CustomerLocation } from "@/core/database/schemas";
import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";
import { GeofenceShapesService } from "@/geofences/geofence-shapes.service";

import { DetentionService } from "../accessorials/detention/detention.service";
import { DriverRequestState, StopMoveDirection } from "../delivery.enums";
import { DeliveriesRepository } from "../delivery/deliveries.repository";
import {
  DeliveryNotFoundException,
  TerminalDeliveryCannotBeEditedException,
} from "../delivery/delivery.exceptions";
import { isDeliveryOpen } from "../delivery/delivery.policy";
import { DriverRequestsRepository } from "../driver-requests/driver-requests.repository";
import type {
  CreateStop,
  UpdateStop,
  MoveStop,
} from "./dto/stop-operation.dto";
import type { StopPlanItem } from "./dto/stop-plan.dto";
import { StopLocationsService } from "./stop-locations.service";
import { normalizeStopPlanItem } from "./stop-plan-normalizer";
import { validateStopPlanInput } from "./stop-plan-validation";
import { StopPlansRepository } from "./stop-plans.repository";
import {
  StopDoesNotBelongToDeliveryException,
  StopNotFoundException,
  StopLimitExceededException,
  IncompleteStopsForActiveRequestException,
  StopWithMilestoneCannotBeRemovedException,
} from "./stops.exceptions";

@Injectable()
export class StopPlansService {
  constructor(
    private readonly deliveriesRepository: DeliveriesRepository,
    private readonly stopPlansRepository: StopPlansRepository,
    private readonly stopLocations: StopLocationsService,
    private readonly detention: DetentionService,
    private readonly driverRequests: DriverRequestsRepository,
    private readonly geofenceShapes: GeofenceShapesService,
    private readonly outbox: OutboxWriter
  ) {}

  @Transactional()
  replace(
    organizationId: string,
    deliveryId: string,
    plan: StopPlanItem[]
  ): Promise<string> {
    // A retained stop sent without `customerLocationId` keeps its saved
    // reference, so a client unaware of the field cannot drop it; send null
    // to detach.
    return this.change(organizationId, deliveryId, (current) =>
      plan.map((stop) => {
        const saved = stop.id
          ? current.find((item) => item.id === stop.id)
          : undefined;

        return stop.customerLocationId === undefined && saved
          ? { ...stop, customerLocationId: saved.customerLocationId }
          : stop;
      })
    );
  }

  @Transactional()
  create(
    organizationId: string,
    deliveryId: string,
    stop: CreateStop
  ): Promise<string> {
    return this.change(organizationId, deliveryId, (plan) => [...plan, stop]);
  }

  @Transactional()
  update(
    organizationId: string,
    deliveryId: string,
    stopId: string,
    patch: UpdateStop
  ): Promise<string> {
    return this.change(organizationId, deliveryId, (plan) => {
      const index = findStopIndex(plan, stopId);

      return plan.map((stop, i) =>
        i === index ? { ...stop, ...patch } : stop
      );
    });
  }

  @Transactional()
  remove(
    organizationId: string,
    deliveryId: string,
    stopId: string
  ): Promise<string> {
    return this.change(organizationId, deliveryId, (plan) => {
      const index = findStopIndex(plan, stopId);

      return plan.filter((_, i) => i !== index);
    });
  }

  @Transactional()
  move(
    organizationId: string,
    deliveryId: string,
    stopId: string,
    direction: MoveStop["direction"]
  ): Promise<string> {
    return this.change(organizationId, deliveryId, (plan) => {
      const index = findStopIndex(plan, stopId);

      const neighborIndex =
        index + (direction === StopMoveDirection.Up ? -1 : 1);

      const stop = plan[index];
      const neighbor = plan[neighborIndex];

      if (stop && neighbor) {
        plan[index] = neighbor;
        plan[neighborIndex] = stop;
      }

      return plan;
    });
  }

  private async change(
    organizationId: string,
    deliveryId: string,
    transform: (current: StopPlanItem[]) => StopPlanItem[]
  ): Promise<string> {
    // Every caller owns a transaction. Read and transform only after acquiring
    // the delivery lock so concurrent operations see the latest committed plan.
    const delivery = await this.deliveriesRepository.findByIdForUpdate(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    if (!isDeliveryOpen(delivery.status)) {
      throw new TerminalDeliveryCannotBeEditedException();
    }

    const currentStops = await this.stopPlansRepository.findCurrent(deliveryId);

    const plan = transform(currentStops.map(toPlanItem));

    if (plan.length > MAX_STOPS_PER_DELIVERY) {
      throw new StopLimitExceededException();
    }

    validateStopPlanInput(plan);

    const ids = plan.flatMap((stop) => (stop.id ? [stop.id] : []));

    const currentById = new Map(currentStops.map((stop) => [stop.id, stop]));

    for (const id of ids) {
      if (!currentById.has(id)) {
        throw new StopDoesNotBelongToDeliveryException();
      }
    }

    const hasActiveRequest =
      await this.stopPlansRepository.hasActiveRequest(deliveryId);

    const isIncompleteStop = plan.some(isIncomplete);

    if (hasActiveRequest && isIncompleteStop) {
      throw new IncompleteStopsForActiveRequestException();
    }

    const changed = hasPlanChanged(currentStops, plan);

    if (changed) {
      const locations = await this.stopLocations.lockForPlan(
        { organizationId, customerId: delivery.customerId },
        plan,
        currentStops
      );

      await this.assertArrivalAreasSavable(plan, currentById, locations);

      const replacement = await this.stopPlansRepository.replace(
        deliveryId,
        currentStops,
        plan,
        locations
      );

      if (replacement.conflictStopId) {
        throw new StopWithMilestoneCannotBeRemovedException();
      }

      // Waiting before the appointment is not billable, so a moved
      // appointment changes the detention the stop's taps produce.
      for (const stopId of appointmentChangedStopIds(currentStops, plan)) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
        await this.detention.syncStop(delivery, stopId, null);
      }

      await this.stopPlansRepository.touchDelivery(deliveryId);
      await this.recordStopsChangedForDriver(delivery.id);
    }

    // After commit: geocoding, distance and next-stop work. Recorded even
    // when nothing changed, as the controller used to queue it: the jobs find
    // nothing to do then.
    await this.outbox.add(OUTBOX_TOPICS.deliveryStopsChanged, deliveryId, {
      version: 1,
      deliveryId,
    });

    return deliveryId;
  }

  /**
   * Checks each arrival area the plan sets against the stop's best known
   * position: its picked location's, else its own saved one.
   */
  private async assertArrivalAreasSavable(
    plan: StopPlanItem[],
    currentById: ReadonlyMap<string, CurrentStop>,
    locations: ReadonlyMap<string, CustomerLocation>
  ) {
    for (const stop of plan) {
      if (stop.arrivalArea === undefined) {
        continue;
      }

      const location = stop.customerLocationId
        ? locations.get(stop.customerLocationId)
        : undefined;

      const saved = stop.id ? currentById.get(stop.id) : undefined;

      // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
      await this.geofenceShapes.assertSavable(
        stop.arrivalArea,
        knownPosition(location) ?? knownPosition(saved)
      );
    }
  }

  /**
   * Records the change for the driver who accepted the delivery, whom
   * notifications tell (with a push) after commit; a pending offer shows the
   * new stops. The plan change has no actor to leave out: brokers are not told.
   */
  private async recordStopsChangedForDriver(deliveryId: string) {
    const request = await this.driverRequests.findActive(deliveryId);

    if (request?.state !== DriverRequestState.Accepted) {
      return;
    }

    await this.outbox.add(OUTBOX_TOPICS.driverRequestStopsChanged, deliveryId, {
      version: 1,
      deliveryId,
      requestId: request.id,
      actorId: null,
      changedAt: new Date().toISOString(),
    });
  }
}

type CurrentStop = Awaited<
  ReturnType<StopPlansRepository["findCurrent"]>
>[number];

function knownPosition(
  place: { latitude: number | null; longitude: number | null } | undefined
) {
  return place === undefined ||
    place.latitude === null ||
    place.longitude === null
    ? null
    : { latitude: place.latitude, longitude: place.longitude };
}

/** Retained stops whose appointment start moves with this plan. */
function appointmentChangedStopIds(
  currentStops: Awaited<ReturnType<StopPlansRepository["findCurrent"]>>,
  plan: StopPlanItem[]
) {
  return plan.flatMap((stop) => {
    const previous = stop.id
      ? currentStops.find((item) => item.id === stop.id)
      : undefined;

    return previous &&
      !sameInstant(
        previous.appointmentStart,
        normalizeStopPlanItem(stop).appointmentStart
      )
      ? [previous.id]
      : [];
  });
}

function isIncomplete(stop: StopPlanItem) {
  return (
    !stop.locationName?.trim() ||
    !stop.street?.trim() ||
    !stop.city?.trim() ||
    !stop.country?.trim()
  );
}

function hasPlanChanged(
  current: Awaited<ReturnType<StopPlansRepository["findCurrent"]>>,
  plan: StopPlanItem[]
) {
  if (current.length !== plan.length) {
    return true;
  }

  return plan.some((stop, position) => {
    const previous = stop.id
      ? current.find((item) => item.id === stop.id)
      : null;

    if (!previous || previous.position !== position) {
      return true;
    }

    return !stopFieldsMatch(previous, stop);
  });
}

function stopFieldsMatch(
  previous: Awaited<ReturnType<StopPlansRepository["findCurrent"]>>[number],
  stop: StopPlanItem
) {
  const normalized = normalizeStopPlanItem(stop);

  // An arrival area sent with the plan is written (and validated) as a change.
  return (
    stop.arrivalArea === undefined &&
    previous.type === normalized.type &&
    previous.locationName === normalized.locationName &&
    previous.street === normalized.street &&
    previous.city === normalized.city &&
    previous.region === normalized.region &&
    previous.postalCode === normalized.postalCode &&
    previous.country === normalized.country &&
    previous.timeZone === normalized.timeZone &&
    previous.instructions === normalized.instructions &&
    previous.customerLocationId === normalized.customerLocationId &&
    sameInstant(previous.appointmentStart, normalized.appointmentStart) &&
    sameInstant(previous.appointmentEnd, normalized.appointmentEnd)
  );
}

function findStopIndex(plan: StopPlanItem[], stopId: string) {
  const index = plan.findIndex((stop) => stop.id === stopId);

  if (index === -1) {
    throw new StopNotFoundException();
  }

  return index;
}

function toPlanItem(
  stop: Awaited<ReturnType<StopPlansRepository["findCurrent"]>>[number]
): StopPlanItem {
  return {
    id: stop.id,
    type: stop.type,
    locationName: stop.locationName,
    street: stop.street,
    city: stop.city,
    region: stop.region,
    postalCode: stop.postalCode,
    country: stop.country,
    timeZone: stop.timeZone,
    appointmentStart: stop.appointmentStart?.toISOString() ?? null,
    appointmentEnd: stop.appointmentEnd?.toISOString() ?? null,
    instructions: stop.instructions,
    customerLocationId: stop.customerLocationId,
  };
}
