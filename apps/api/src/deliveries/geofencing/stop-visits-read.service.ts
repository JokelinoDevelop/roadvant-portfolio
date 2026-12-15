import { Injectable } from "@nestjs/common";

import { DeliveriesReadRepository } from "../delivery/deliveries-read.repository";
import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import type { StopVisitsResponseInput } from "./dto/stop-visits.dto";
import { StopVisitsRepository } from "./stop-visits.repository";

/**
 * Broker reads of a delivery's stop visits, with the same scoping as
 * tracking history: `delivery:read` in the active organization, and another
 * organization's delivery is indistinguishable from a missing one.
 */
@Injectable()
export class StopVisitsReadService {
  constructor(
    private readonly deliveries: DeliveriesReadRepository,
    private readonly visits: StopVisitsRepository
  ) {}

  async list(
    organizationId: string,
    deliveryId: string
  ): Promise<StopVisitsResponseInput> {
    const delivery = await this.deliveries.findById(organizationId, deliveryId);

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    const visits = await this.visits.listForDelivery(
      organizationId,
      deliveryId
    );

    return {
      data: visits.flatMap((visit) =>
        visit.confirmedAt ? [{ ...visit, confirmedAt: visit.confirmedAt }] : []
      ),
    };
  }
}
