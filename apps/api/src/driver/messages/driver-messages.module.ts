import { Module } from "@nestjs/common";

import { DeliveryMessagesModule } from "@/deliveries/messages/delivery-messages.module";

import { DriverMessagesController } from "./driver-messages.controller";

@Module({
  imports: [DeliveryMessagesModule],
  controllers: [DriverMessagesController],
})
export class DriverMessagesModule {}
