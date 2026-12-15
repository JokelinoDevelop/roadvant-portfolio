import { Module } from "@nestjs/common";

import { BrokerMessagesController } from "./broker-messages.controller";
import { DeliveryMessagesRepository } from "./delivery-messages.repository";
import { DeliveryMessagesService } from "./delivery-messages.service";

/** Delivery chat between the broker's team and the delivery's driver. */
@Module({
  imports: [],
  controllers: [BrokerMessagesController],
  providers: [DeliveryMessagesRepository, DeliveryMessagesService],
  exports: [DeliveryMessagesService],
})
export class DeliveryMessagesModule {}
