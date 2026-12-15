import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import { DeliveriesRepository } from "./deliveries.repository";
import { isValidSnoozeUntil } from "./delivery-attention-snooze";
import {
  DeliveryNotFoundException,
  InvalidAttentionSnoozeException,
  TerminalDeliveryCannotBeEditedException,
} from "./delivery.exceptions";
import { isDeliveryOpen } from "./delivery.policy";

/**
 * Sets a load aside in Needs attention for a while: it leaves the view, its
 * count and the sidebar badge until the time passes, while its rows keep
 * their reasons and notifications keep coming.
 */
@Injectable()
export class DeliveryAttentionSnoozeService {
  constructor(private readonly deliveries: DeliveriesRepository) {}

  @Transactional()
  async snooze(organizationId: string, deliveryId: string, until: Date) {
    if (!isValidSnoozeUntil(until, Date.now())) {
      throw new InvalidAttentionSnoozeException();
    }

    const delivery = await this.deliveries.findByIdForUpdate(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    // A closed load's reasons are paperwork, which To close out lists.
    if (!isDeliveryOpen(delivery.status)) {
      throw new TerminalDeliveryCannotBeEditedException();
    }

    return this.write(organizationId, deliveryId, until);
  }

  /** Ends a snooze early; a load that was not snoozed stays as it is. */
  @Transactional()
  end(organizationId: string, deliveryId: string) {
    return this.write(organizationId, deliveryId, null);
  }

  private async write(
    organizationId: string,
    deliveryId: string,
    until: Date | null
  ) {
    const delivery = await this.deliveries.setAttentionSnooze(
      organizationId,
      deliveryId,
      until
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    return { attentionSnoozedUntil: delivery.attentionSnoozedUntil };
  }
}
