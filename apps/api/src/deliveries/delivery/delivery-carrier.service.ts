import { Injectable } from "@nestjs/common";

import { CarriersService } from "@/carriers/carriers.service";
import type { Carrier, Delivery } from "@/core/database/schemas";

import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DriverRequestState } from "../delivery.enums";
import { DriverRequestsRepository } from "../driver-requests/driver-requests.repository";
import { carrierChangeActivities } from "./delivery-carrier-activity";
import {
  DeliveryCarrierChangeRequiresRevokeException,
  DeliveryCarrierLockedByAssignmentException,
} from "./delivery.exceptions";

type CarrierFields = Parameters<typeof carrierChangeActivities>[0];

type CarrierChangeActor = { actorId: string; changedBy: "broker" | "driver" };

/**
 * The carrier side of delivery writes: who may change a load's carrier and
 * the timeline of carrier, carrier rate and truck/trailer changes. Callers
 * hold the delivery row lock, which driver accept/decline also take, so the
 * request state read here cannot change before the write commits.
 */
@Injectable()
export class DeliveryCarrierService {
  constructor(
    private readonly carriers: CarriersService,
    private readonly requests: DriverRequestsRepository,
    private readonly activity: ActivityWriterRepository
  ) {}

  /** Lock and validate a carrier for a new delivery (404, or 409 blocked/archived). */
  lockAssignableCarrier(organizationId: string, carrierId: string) {
    return this.carriers.lockCarrierAndValidateForDelivery(
      organizationId,
      carrierId
    );
  }

  /**
   * Allow replacing or removing a delivery's carrier only while no driver
   * request is active: an accepted driver works for the current carrier, and
   * a pending offer went to one of its drivers. A new carrier is locked and
   * must be active and not archived.
   */
  async assertCarrierChange(
    organizationId: string,
    deliveryId: string,
    nextCarrierId: string | null
  ): Promise<Carrier | null> {
    const activeRequest = await this.requests.findActive(deliveryId);

    if (activeRequest?.state === DriverRequestState.Accepted) {
      throw new DeliveryCarrierLockedByAssignmentException();
    }

    if (activeRequest?.state === DriverRequestState.Pending) {
      throw new DeliveryCarrierChangeRequiresRevokeException();
    }

    return nextCarrierId === null
      ? null
      : this.lockAssignableCarrier(organizationId, nextCarrierId);
  }

  /** Append activity for what changed between the two snapshots, in the caller's transaction. */
  async recordChanges(
    organizationId: string,
    before: CarrierFields,
    after: Delivery,
    actor: CarrierChangeActor
  ) {
    const carrierNames = await this.carrierNames(organizationId, [
      before.carrierId,
      after.carrierId,
    ]);

    const events = carrierChangeActivities(before, after, {
      ...actor,
      occurredAt: new Date(),
      carrierNames,
    });

    for (const event of events) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- At most three events, appended in timeline order within one transaction.
      await this.activity.append(event);
    }
  }

  private async carrierNames(
    organizationId: string,
    carrierIds: (string | null)[]
  ) {
    const names = new Map<string, string>();

    for (const carrierId of new Set(carrierIds)) {
      if (carrierId !== null) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- At most two carriers, read in the caller's transaction.
        const carrier = await this.carriers.get(organizationId, carrierId);
        names.set(carrierId, carrier.name);
      }
    }

    return names;
  }
}

/**
 * The carrier's detention terms copied onto a load when it is assigned, like
 * a rate confirmation; none without a carrier.
 */
export function carrierTermsSnapshot(carrier: Carrier | null) {
  return {
    carrierDetentionFreeMinutes: carrier?.detentionFreeMinutes ?? null,
    carrierDetentionRateCents: carrier?.detentionRateCents ?? null,
  };
}
