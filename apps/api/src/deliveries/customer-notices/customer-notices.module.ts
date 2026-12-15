import { Module } from "@nestjs/common";

import { CustomerNoticesRepository } from "./customer-notices.repository";

/**
 * Delay notices to the customer. The repository lives here; the sending
 * workflow reads the delivery's live ETA and makes tracking links, so it is
 * registered with the other workflows in `DeliveriesModule`.
 */
@Module({
  providers: [CustomerNoticesRepository],
  exports: [CustomerNoticesRepository],
})
export class CustomerNoticesModule {}
