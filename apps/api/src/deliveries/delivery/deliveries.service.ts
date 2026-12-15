import { Transactional, TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import { isUniqueViolation } from "@/common/database/errors";
import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import type { Delivery, RosterDriver } from "@/core/database/schemas";
import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";
import { CustomersService } from "@/customers/customers.service";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import { DeliveryStatus, DriverRequestState } from "../delivery.enums";
import { DriverRequestRevocationService } from "../driver-requests/driver-request-revocation.service";
import { DriverRequestsRepository } from "../driver-requests/driver-requests.repository";
import { StopLocationsService } from "../stops/stop-locations.service";
import { validateStopPlanInput } from "../stops/stop-plan-validation";
import { TrackingClosureService } from "../tracking/tracking-closure.service";
import { DeliveriesRepository } from "./deliveries.repository";
import { withoutCarrierFields } from "./delivery-carrier-activity";
import {
  carrierTermsSnapshot,
  DeliveryCarrierService,
} from "./delivery-carrier.service";
import {
  assertSingleAssignee,
  DeliveryRosterDriverService,
  rosterDriverEquipment,
} from "./delivery-roster-driver.service";
import {
  DeliveryAlreadyTerminalException,
  DeliveryLifecycleTransactionRequiredError,
  DeliveryCannotBeCompletedException,
  DeliveryLoadNumberAlreadyExistsException,
  DeliveryNotFoundException,
  DeliveryStopsMustBeDepartedException,
  TerminalDeliveryCannotBeEditedException,
} from "./delivery.exceptions";
import {
  canCompleteStatus,
  hasDepartedStops,
  isDeliveryOpen,
} from "./delivery.policy";
import type {
  CreateDeliveryInput,
  UpdateDeliveryInput,
} from "./dto/delivery-write.dto";

@Injectable()
export class DeliveriesService {
  constructor(
    private readonly deliveriesRepository: DeliveriesRepository,
    private readonly driverRequestsRepository: DriverRequestsRepository,
    private readonly requestRevocation: DriverRequestRevocationService,
    private readonly customersService: CustomersService,
    private readonly deliveryCarrier: DeliveryCarrierService,
    private readonly deliveryRosterDriver: DeliveryRosterDriverService,
    private readonly stopLocations: StopLocationsService,
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>,
    private readonly closure: TrackingClosureService,
    private readonly outbox: OutboxWriter
  ) {}

  /**
   * Books a delivery. The customer must be inside the creator's customer
   * scope; one they cannot see is a 404.
   */
  @Transactional()
  async create(
    organizationId: string,
    userId: string,
    scope: CustomerScope,
    body: CreateDeliveryInput
  ): Promise<string> {
    try {
      validateStopPlanInput(body.stops ?? []);

      await this.customersService.lockCustomerAndValidateForDelivery(
        organizationId,
        body.customerId,
        scope
      );

      const locations = await this.stopLocations.lockForPlan(
        { organizationId, customerId: body.customerId },
        body.stops ?? []
      );

      const carrier = body.carrierId
        ? await this.deliveryCarrier.lockAssignableCarrier(
            organizationId,
            body.carrierId
          )
        : null;

      const rosterDriver = body.rosterDriverId
        ? await this.deliveryRosterDriver.lockAssignableDriver(
            organizationId,
            body.rosterDriverId
          )
        : null;

      const delivery = await this.deliveriesRepository.create(
        organizationId,
        userId,
        {
          ...withRosterDriverEquipment(body, rosterDriver),
          loadNumber: body.loadNumber.trim(),
        },
        carrierTermsSnapshot(carrier),
        locations
      );

      await this.deliveryCarrier.recordChanges(
        organizationId,
        withoutCarrierFields(delivery.id),
        delivery,
        { actorId: userId, changedBy: "broker" }
      );

      await this.recordStopsChanged(delivery.id);

      return delivery.id;
    } catch (error) {
      if (
        isUniqueViolation(error, "deliveries_organization_load_number_uidx")
      ) {
        throw new DeliveryLoadNumberAlreadyExistsException();
      }

      throw error;
    }
  }

  /**
   * Edit load details. Changing the carrier or the roster driver is allowed
   * only while no driver request is active, and a load never has both;
   * carrier, carrier rate and truck/trailer changes are recorded on the
   * timeline. A new customer must be inside the actor's customer scope.
   */
  @Transactional()
  async update(
    organizationId: string,
    deliveryId: string,
    { actorId, scope }: { actorId: string; scope: CustomerScope },
    input: UpdateDeliveryInput
  ): Promise<string> {
    const existingDelivery = await this.deliveriesRepository.findByIdForUpdate(
      organizationId,
      deliveryId
    );

    if (!existingDelivery) {
      throw new DeliveryNotFoundException();
    }

    if (!isDeliveryOpen(existingDelivery.status)) {
      throw new TerminalDeliveryCannotBeEditedException();
    }

    if (input.customerId && input.customerId !== existingDelivery.customerId) {
      await this.customersService.lockCustomerAndValidateForDelivery(
        organizationId,
        input.customerId,
        scope
      );

      // Stops keep their addresses, but the locations they were picked from
      // belong to the previous customer.
      await this.deliveriesRepository.clearStopCustomerLocations(deliveryId);
    }

    assertSingleAssignee({
      carrierId:
        input.carrierId === undefined
          ? existingDelivery.carrierId
          : input.carrierId,
      rosterDriverId:
        input.rosterDriverId === undefined
          ? existingDelivery.rosterDriverId
          : input.rosterDriverId,
    });

    const carrierChanges =
      input.carrierId !== undefined &&
      input.carrierId !== existingDelivery.carrierId;

    const rosterDriverChanges =
      input.rosterDriverId !== undefined &&
      input.rosterDriverId !== existingDelivery.rosterDriverId;

    const nextRosterDriver = rosterDriverChanges
      ? await this.deliveryRosterDriver.assertDriverChange(
          organizationId,
          deliveryId,
          input.rosterDriverId ?? null
        )
      : undefined;

    const carrierTerms = carrierChanges
      ? carrierTermsSnapshot(
          await this.deliveryCarrier.assertCarrierChange(
            organizationId,
            deliveryId,
            input.carrierId ?? null
          )
        )
      : undefined;

    try {
      const updatedDelivery = await this.deliveriesRepository.update(
        organizationId,
        deliveryId,
        withDriverPayForDriverChange(
          existingDelivery,
          withCarrierPayForCarrierChange(
            existingDelivery,
            withEquipmentForAssigneeChange(
              existingDelivery,
              input,
              nextRosterDriver
            )
          )
        ),
        carrierTerms
      );

      if (!updatedDelivery) {
        throw new DeliveryNotFoundException();
      }

      await this.deliveryCarrier.recordChanges(
        organizationId,
        existingDelivery,
        updatedDelivery,
        { actorId, changedBy: "broker" }
      );
    } catch (error) {
      if (
        isUniqueViolation(error, "deliveries_organization_load_number_uidx")
      ) {
        throw new DeliveryLoadNumberAlreadyExistsException();
      }

      throw error;
    }

    return deliveryId;
  }

  /**
   * Complete a delivery after all current stops have departed, closing tracking.
   * Broker and driver callers must hold its `withLockedDelivery` boundary so
   * related activity, command outcomes, and response reads commit together.
   */
  async complete(
    organizationId: string,
    deliveryId: string,
    actorId: string
  ): Promise<string> {
    this.requireLifecycleTransaction();

    const delivery = await this.deliveriesRepository.findByIdForUpdate(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    if (!canCompleteStatus(delivery.status)) {
      throw new DeliveryCannotBeCompletedException();
    }

    const stops = await this.deliveriesRepository.findCurrentStops(deliveryId);

    if (!hasDepartedStops(stops)) {
      throw new DeliveryStopsMustBeDepartedException();
    }

    const activeRequest =
      await this.driverRequestsRepository.findActive(deliveryId);

    if (activeRequest?.state === DriverRequestState.Pending) {
      await this.requestRevocation.revoke(activeRequest, delivery, actorId);
    }

    await this.closure.closeDelivery(deliveryId, "completed", actorId);

    await this.deliveriesRepository.updateLifecycle(
      organizationId,
      deliveryId,
      DeliveryStatus.Completed,
      actorId
    );

    // Notifications decide who is told, after commit.
    await this.outbox.add(OUTBOX_TOPICS.deliveryCompleted, deliveryId, {
      version: 1,
      deliveryId,
      actorId,
    });

    return deliveryId;
  }

  /**
   * Cancel an open delivery, revoking its active request and closing tracking.
   * The broker caller must hold its `withLockedDelivery` boundary through the
   * response read. Driver assignment cancellation is a separate operation.
   */
  async cancel(
    organizationId: string,
    deliveryId: string,
    actorId: string
  ): Promise<string> {
    this.requireLifecycleTransaction();

    const delivery = await this.deliveriesRepository.findByIdForUpdate(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    if (!isDeliveryOpen(delivery.status)) {
      throw new DeliveryAlreadyTerminalException();
    }

    const activeRequest =
      await this.driverRequestsRepository.findActive(deliveryId);

    if (activeRequest) {
      await this.requestRevocation.revoke(activeRequest, delivery, actorId);
    }

    await this.closure.closeDelivery(deliveryId, "broker_action", actorId);

    await this.deliveriesRepository.updateLifecycle(
      organizationId,
      deliveryId,
      DeliveryStatus.Cancelled,
      actorId
    );

    // Its driver keeps reading the chat; a pending offer was never theirs.
    if (activeRequest?.state === DriverRequestState.Accepted) {
      await this.deliveriesRepository.recordCancelledAssignment(
        organizationId,
        deliveryId,
        activeRequest.id
      );
    }

    return deliveryId;
  }

  private requireLifecycleTransaction(): void {
    if (!this.txHost.isTransactionActive()) {
      throw new DeliveryLifecycleTransactionRequiredError();
    }
  }

  /** Geocoding and distance work, after the delivery's stops are written. */
  private async recordStopsChanged(deliveryId: string) {
    await this.outbox.add(OUTBOX_TOPICS.deliveryStopsChanged, deliveryId, {
      version: 1,
      deliveryId,
    });
  }
}

/**
 * Truck and trailer belong to whoever runs the load. A new roster driver
 * brings their own numbers, and a carrier change clears them, unless the same
 * edit supplies new ones.
 * @param nextRosterDriver the load's new roster driver (null when removed);
 * undefined when the roster driver does not change.
 */
function withEquipmentForAssigneeChange(
  existingDelivery: Pick<Delivery, "carrierId">,
  input: UpdateDeliveryInput,
  nextRosterDriver: RosterDriver | null | undefined
): UpdateDeliveryInput {
  if (nextRosterDriver !== undefined) {
    return { ...rosterDriverEquipment(nextRosterDriver), ...input };
  }

  if (
    input.carrierId === undefined ||
    input.carrierId === existingDelivery.carrierId
  ) {
    return input;
  }

  return {
    truckNumber: null,
    trailerNumber: null,
    ...input,
  };
}

/**
 * What the broker pays belongs to the carrier it was agreed with: a carrier
 * change clears the carrier rate unless the same edit sends one. Otherwise a
 * new carrier's driver would see the previous carrier's pay.
 */
function withCarrierPayForCarrierChange(
  existingDelivery: Pick<Delivery, "carrierId">,
  input: UpdateDeliveryInput
): UpdateDeliveryInput {
  if (
    input.carrierId === undefined ||
    input.carrierId === existingDelivery.carrierId ||
    input.carrierRateCents !== undefined
  ) {
    return input;
  }

  return { ...input, carrierRateCents: null };
}

/**
 * Driver pay is agreed with one driver: changing the roster driver clears it
 * unless the same edit sends it, like carrier pay on a carrier change.
 */
function withDriverPayForDriverChange(
  existingDelivery: Pick<Delivery, "rosterDriverId">,
  input: UpdateDeliveryInput
): UpdateDeliveryInput {
  if (
    input.rosterDriverId === undefined ||
    input.rosterDriverId === existingDelivery.rosterDriverId ||
    input.driverPayCents !== undefined
  ) {
    return input;
  }

  return { ...input, driverPayCents: null };
}

/** A new load run by a roster driver takes their truck and trailer unless sent. */
function withRosterDriverEquipment(
  body: CreateDeliveryInput,
  rosterDriver: RosterDriver | null
): CreateDeliveryInput {
  if (rosterDriver === null) {
    return body;
  }

  return {
    ...body,
    truckNumber:
      body.truckNumber === undefined
        ? rosterDriver.truckNumber
        : body.truckNumber,
    trailerNumber:
      body.trailerNumber === undefined
        ? rosterDriver.trailerNumber
        : body.trailerNumber,
  };
}
