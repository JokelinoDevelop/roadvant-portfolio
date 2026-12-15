import { Injectable } from "@nestjs/common";

import { DeliveriesRepository } from "../delivery/deliveries.repository";
import { DeliveryCarrierService } from "../delivery/delivery-carrier.service";
import { DeliveryTransactionsService } from "../delivery/delivery-transactions.service";
import {
  DriverAssignmentNotActionableException,
  DriverAssignmentNotFoundException,
} from "../driver-requests/driver-requests.exceptions";
import { TrackingSessionsRepository } from "../tracking/tracking-sessions.repository";
import type { DriverEquipmentNumbers } from "./driver-equipment.schema";

/**
 * The assigned driver enters or confirms the truck and trailer numbers of
 * their own accepted assignment, on accepting or later. Same ownership and
 * lock rules as driver progress: ownership is checked before and again
 * under the driver-first delivery lock, and only an accepted assignment of
 * an active delivery can change. Setting the same numbers again is a no-op.
 */
@Injectable()
export class DriverEquipmentService {
  constructor(
    private readonly assignments: TrackingSessionsRepository,
    private readonly transactions: DeliveryTransactionsService,
    private readonly deliveries: DeliveriesRepository,
    private readonly deliveryCarrier: DeliveryCarrierService
  ) {}

  async setNumbers(
    driverId: string,
    requestId: string,
    numbers: DriverEquipmentNumbers
  ) {
    const assignmentBeforeLock = await this.requireOwnedAssignment(
      driverId,
      requestId
    );

    // The callback runs only after driver/delivery locks have been acquired.
    return this.transactions.withLockedDelivery(
      assignmentBeforeLock.delivery.id,
      [driverId],
      () => this.applyNumbers(driverId, requestId, numbers)
    );
  }

  private async applyNumbers(
    driverId: string,
    requestId: string,
    numbers: DriverEquipmentNumbers
  ) {
    const { assignment, delivery } = await this.requireOwnedAssignment(
      driverId,
      requestId
    );

    if (assignment.state !== "accepted" || delivery.status !== "active") {
      throw new DriverAssignmentNotActionableException();
    }

    const updatedDelivery =
      (await this.deliveries.updateEquipmentNumbers(delivery.id, numbers)) ??
      delivery;

    await this.deliveryCarrier.recordChanges(
      delivery.organizationId,
      delivery,
      updatedDelivery,
      { actorId: driverId, changedBy: "driver" }
    );

    return {
      requestId,
      deliveryId: delivery.id,
      truckNumber: updatedDelivery.truckNumber,
      trailerNumber: updatedDelivery.trailerNumber,
    };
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
}
