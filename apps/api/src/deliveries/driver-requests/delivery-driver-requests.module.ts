import { Module } from "@nestjs/common";

import { ActivityWriterModule } from "../activity/activity-writer.module";
import { DeliveryCoreModule } from "../delivery/delivery-core.module";
import { RequestEmailsModule } from "../email/request-emails.module";
import { TrackingModule } from "../tracking/tracking.module";
import { DriverDecisionsService } from "./driver-decisions.service";
import { DriverRequestRevocationService } from "./driver-request-revocation.service";

/**
 * A driver's decisions on a request and the revocation of requests. Sending a
 * request (BrokerDriverRequestsService and its controller) spans deliveries,
 * stops, emails and roster drivers, so it is a workflow in DeliveriesModule.
 * Named apart from driver/requests' DriverRequestsModule.
 */
@Module({
  imports: [
    DeliveryCoreModule,
    RequestEmailsModule,
    TrackingModule,
    ActivityWriterModule,
  ],
  providers: [DriverDecisionsService, DriverRequestRevocationService],
  exports: [DriverDecisionsService, DriverRequestRevocationService],
})
export class DeliveryDriverRequestsModule {}
