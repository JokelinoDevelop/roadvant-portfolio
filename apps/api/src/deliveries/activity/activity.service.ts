import { Injectable } from "@nestjs/common";

import { buildPaginatedResponse } from "@/common/schemas/pagination.schema";

import { DeliveriesReadRepository } from "../delivery/deliveries-read.repository";
import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import { ActivityRepository } from "./activity.repository";
import type { ActivityQuery } from "./dto/activity.dto";

@Injectable()
export class ActivityService {
  constructor(
    private readonly activityRepository: ActivityRepository,
    private readonly deliveriesReadRepository: DeliveriesReadRepository
  ) {}

  /**
   * A delivery's timeline, newest first. Carrier rate changes and payable
   * accessorial charges reveal carrier pay, so they are left out for actors who
   * cannot read rates (`canViewCarrierPay` false).
   */
  async list(
    organizationId: string,
    deliveryId: string,
    query: Pick<ActivityQuery, "page" | "pageSize">,
    canViewCarrierPay: boolean
  ) {
    const delivery = await this.deliveriesReadRepository.findById(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    const { events, total } = await this.activityRepository.list(
      deliveryId,
      query.page,
      query.pageSize,
      canViewCarrierPay
    );

    return buildPaginatedResponse(events, {
      page: query.page,
      pageSize: query.pageSize,
      total,
    });
  }
}
