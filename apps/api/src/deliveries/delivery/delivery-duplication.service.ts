import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import { isUniqueViolation } from "@/common/database/errors";
import type { DeliveryStop } from "@/core/database/schemas";
import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";
import { CustomersService } from "@/customers/customers.service";
import { CustomerLocationsService } from "@/customers/locations/customer-locations.service";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DeliveriesReadRepository } from "./deliveries-read.repository";
import { DeliveriesRepository } from "./deliveries.repository";
import {
  duplicateDeliveryValues,
  duplicateStopValues,
} from "./delivery-duplicate";
import {
  DeliveryLoadNumberAlreadyExistsException,
  DeliveryNotFoundException,
} from "./delivery.exceptions";
import type { DuplicateDeliveryInput } from "./dto/duplicate-delivery.dto";

/** Stable event ID; a delivery is created by duplication at most once. */
export function duplicatedActivityId(deliveryId: string) {
  return `duplicated:${deliveryId}`;
}

/**
 * Starts a new draft from an existing delivery of the same organization, for
 * brokers who run the same lane again. Any source status qualifies, terminal
 * ones included; what is copied is decided by `delivery-duplicate.ts`.
 */
@Injectable()
export class DeliveryDuplicationService {
  constructor(
    private readonly deliveriesRead: DeliveriesReadRepository,
    private readonly deliveries: DeliveriesRepository,
    private readonly customers: CustomersService,
    private readonly customerLocations: CustomerLocationsService,
    private readonly activity: ActivityWriterRepository,
    private readonly outbox: OutboxWriter
  ) {}

  /**
   * Creates the copy with its stops and a "duplicated from" activity event,
   * returning the new delivery's ID. The customer is locked and validated as
   * on create, so a copy of an archived customer's load is refused.
   */
  @Transactional()
  async duplicate(
    organizationId: string,
    sourceDeliveryId: string,
    { actorId, scope }: { actorId: string; scope: CustomerScope },
    input: DuplicateDeliveryInput
  ): Promise<string> {
    const source = await this.deliveriesRead.findById(
      organizationId,
      sourceDeliveryId
    );

    if (!source) {
      throw new DeliveryNotFoundException();
    }

    await this.customers.lockCustomerAndValidateForDelivery(
      organizationId,
      source.customerId,
      scope
    );

    const sourceStops = await this.deliveries.findCurrentStops(source.id);

    const pickableLocationIds = await this.pickableLocationIds(
      { organizationId, customerId: source.customerId },
      sourceStops
    );

    try {
      const copy = await this.deliveries.insertWithStops(
        duplicateDeliveryValues(source, {
          loadNumber: input.loadNumber,
          createdBy: actorId,
        }),
        (deliveryId) =>
          duplicateStopValues(sourceStops, deliveryId, pickableLocationIds)
      );

      await this.activity.append({
        id: duplicatedActivityId(copy.id),
        deliveryId: copy.id,
        occurredAt: copy.createdAt,
        actorId,
        details: {
          kind: "duplicated",
          sourceDeliveryId: source.id,
          sourceLoadNumber: source.loadNumber,
        },
      });

      // Copied stops keep resolved coordinates; only unresolved work is queued.
      await this.outbox.add(OUTBOX_TOPICS.deliveryStopsChanged, copy.id, {
        version: 1,
        deliveryId: copy.id,
      });

      return copy.id;
    } catch (error) {
      if (
        isUniqueViolation(error, "deliveries_organization_load_number_uidx")
      ) {
        throw new DeliveryLoadNumberAlreadyExistsException();
      }

      throw error;
    }
  }

  /** The source stops' customer locations that are not archived, locked for the copy. */
  private async pickableLocationIds(
    scope: { organizationId: string; customerId: string },
    sourceStops: readonly DeliveryStop[]
  ) {
    const locations = await this.customerLocations.lockForStops(
      scope,
      sourceStops.flatMap((stop) =>
        stop.customerLocationId ? [stop.customerLocationId] : []
      ),
      new Set()
    );

    return new Set(
      [...locations.values()]
        .filter((location) => !location.archivedAt)
        .map((location) => location.id)
    );
  }
}
