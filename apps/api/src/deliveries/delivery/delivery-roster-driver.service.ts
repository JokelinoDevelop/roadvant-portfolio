import { Injectable } from "@nestjs/common";

import { normalizeEmail } from "@/common/utils/email";
import type { Delivery, RosterDriver } from "@/core/database/schemas";
import { RosterDriversService } from "@/roster-drivers/roster-drivers.service";

import { DriverRequestState } from "../delivery.enums";
import { DeliveryRunByRosterDriverException } from "../driver-requests/driver-requests.exceptions";
import { DriverRequestsRepository } from "../driver-requests/driver-requests.repository";
import type { DriverRequestRecipient } from "../driver-requests/dto/driver-request.dto";
import { DeliveriesRepository } from "./deliveries.repository";
import { DeliveryCarrierService } from "./delivery-carrier.service";
import {
  DeliveryAssigneeConflictException,
  DeliveryNotFoundException,
  DeliveryRosterDriverChangeRequiresRevokeException,
  DeliveryRosterDriverLockedByAssignmentException,
} from "./delivery.exceptions";

type AssigneeIds = Pick<Delivery, "carrierId" | "rosterDriverId">;

/**
 * The own-driver side of delivery writes: which roster driver runs a load
 * and the truck and trailer that come with them. Callers hold the delivery
 * row lock, which driver accept/decline also take, so the request state read
 * here cannot change before the write commits. The roster driver is locked
 * after the delivery; archiving takes the same driver lock.
 */
@Injectable()
export class DeliveryRosterDriverService {
  constructor(
    private readonly rosterDrivers: RosterDriversService,
    private readonly requests: DriverRequestsRepository,
    private readonly deliveries: DeliveriesRepository,
    private readonly deliveryCarrier: DeliveryCarrierService
  ) {}

  /** Lock and validate a roster driver for a load (404, or 409 archived). */
  lockAssignableDriver(organizationId: string, rosterDriverId: string) {
    return this.rosterDrivers.lockAssignableForDelivery(
      organizationId,
      rosterDriverId
    );
  }

  /**
   * The email a request goes to, and whether it is one of the organization's
   * own drivers. A roster driver is put on the load first, also when typed by
   * email on a load without a carrier, so their availability follows the
   * load. Any other typed email is refused on a load run by a roster driver,
   * so the load's driver and its active request agree.
   */
  async resolveRequestRecipient(
    organizationId: string,
    delivery: Delivery,
    recipient: DriverRequestRecipient,
    senderId: string
  ) {
    const assign = async (rosterDriverId: string) => ({
      email: await this.assignForRequest(
        organizationId,
        delivery,
        rosterDriverId,
        senderId
      ),
      ownDriver: true,
    });

    if ("rosterDriverId" in recipient) {
      return await assign(recipient.rosterDriverId);
    }

    const email = normalizeEmail(recipient.email);

    const matchedRosterDriverId = await this.rosterDriverForTypedEmail(
      organizationId,
      delivery,
      email
    );

    if (matchedRosterDriverId !== undefined) {
      return await assign(matchedRosterDriverId);
    }

    if (delivery.rosterDriverId !== null) {
      throw new DeliveryRunByRosterDriverException();
    }

    return { email, ownDriver: false };
  }

  /** A carrier's load keeps typed emails as they are; otherwise a roster match. */
  private rosterDriverForTypedEmail(
    organizationId: string,
    delivery: Delivery,
    email: string
  ) {
    if (delivery.carrierId !== null) {
      return Promise.resolve();
    }

    return this.rosterDrivers.findActiveIdByEmail(organizationId, email);
  }

  /**
   * Allow replacing or removing a load's roster driver through an edit only
   * while no driver request is active: a pending offer or an accepted
   * assignment belongs to the current driver. Sending a request to another
   * roster driver is the way to reassign an offered load.
   */
  async assertDriverChange(
    organizationId: string,
    deliveryId: string,
    nextRosterDriverId: string | null
  ): Promise<RosterDriver | null> {
    const activeRequest = await this.requests.findActive(deliveryId);

    if (activeRequest?.state === DriverRequestState.Accepted) {
      throw new DeliveryRosterDriverLockedByAssignmentException();
    }

    if (activeRequest?.state === DriverRequestState.Pending) {
      throw new DeliveryRosterDriverChangeRequiresRevokeException();
    }

    return nextRosterDriverId === null
      ? null
      : this.lockAssignableDriver(organizationId, nextRosterDriverId);
  }

  /**
   * Puts a roster driver on a load as a driver request is sent to them. A new
   * driver brings their truck and trailer numbers, recorded on the timeline.
   * The caller revokes any previous request in the same transaction.
   * @returns the email the request is addressed to.
   */
  private async assignForRequest(
    organizationId: string,
    delivery: Delivery,
    rosterDriverId: string,
    actorId: string
  ): Promise<string> {
    if (delivery.carrierId !== null) {
      throw new DeliveryAssigneeConflictException();
    }

    const driver = await this.lockAssignableDriver(
      organizationId,
      rosterDriverId
    );

    if (delivery.rosterDriverId === driver.id) {
      return driver.email;
    }

    const updatedDelivery = await this.deliveries.update(
      organizationId,
      delivery.id,
      {
        rosterDriverId: driver.id,
        truckNumber: driver.truckNumber,
        trailerNumber: driver.trailerNumber,
      }
    );

    if (!updatedDelivery) {
      throw new DeliveryNotFoundException();
    }

    await this.deliveryCarrier.recordChanges(
      organizationId,
      delivery,
      updatedDelivery,
      { actorId, changedBy: "broker" }
    );

    return driver.email;
  }
}

/** Rejects a write that would leave a load with both a carrier and a roster driver. */
export function assertSingleAssignee({
  carrierId,
  rosterDriverId,
}: AssigneeIds) {
  if (carrierId !== null && rosterDriverId !== null) {
    throw new DeliveryAssigneeConflictException();
  }
}

/** A roster driver's unit numbers, prefilled onto a load they now run. */
export function rosterDriverEquipment(driver: RosterDriver | null) {
  return {
    truckNumber: driver?.truckNumber ?? null,
    trailerNumber: driver?.trailerNumber ?? null,
  };
}
