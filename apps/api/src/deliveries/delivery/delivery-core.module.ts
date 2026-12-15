import { Module } from "@nestjs/common";

import { DriverRequestsRepository } from "../driver-requests/driver-requests.repository";
import { DeliveriesReadRepository } from "./deliveries-read.repository";
import { DeliveriesRepository } from "./deliveries.repository";
import { DeliveryLocksRepository } from "./delivery-locks.repository";
import { DeliveryTransactionsService } from "./delivery-transactions.service";
import { DeliveryPolicy } from "./delivery.policy";

/**
 * The delivery records every deliveries sub-module builds on: the delivery and
 * driver request repositories, delivery locks, the locked-delivery transaction
 * boundary and the delivery policy. Depends on no other deliveries sub-module.
 * DriverRequestsRepository lives in driver-requests/ but delivery, stops,
 * driver progress and driver requests all read it, so it is registered here
 * (rule C3.2).
 */
@Module({
  providers: [
    DeliveriesRepository,
    DeliveriesReadRepository,
    DeliveryLocksRepository,
    DeliveryTransactionsService,
    DeliveryPolicy,
    DriverRequestsRepository,
  ],
  exports: [
    DeliveriesRepository,
    DeliveriesReadRepository,
    DeliveryLocksRepository,
    DeliveryTransactionsService,
    DeliveryPolicy,
    DriverRequestsRepository,
  ],
})
export class DeliveryCoreModule {}
