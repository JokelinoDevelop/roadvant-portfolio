import { Module } from "@nestjs/common";

import { DeliveryDocumentsModule } from "@/deliveries/documents/delivery-documents.module";

import { DriverDocumentsController } from "./driver-documents.controller";

@Module({
  imports: [DeliveryDocumentsModule],
  controllers: [DriverDocumentsController],
})
export class DriverDocumentsModule {}
