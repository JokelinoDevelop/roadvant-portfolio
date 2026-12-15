import { Module } from "@nestjs/common";

import { CarriersModule } from "@/carriers/carriers.module";
import { CustomersModule } from "@/customers/customers.module";
import { RosterDriversModule } from "@/roster-drivers/roster-drivers.module";

import { ActivityWriterModule } from "./activity/activity-writer.module";
import { ActivityModule } from "./activity/activity.module";
import { ApproachModule } from "./approach/approach.module";
import { CheckInsModule } from "./check-ins/check-ins.module";
import { CustomerNoticesController } from "./customer-notices/customer-notices.controller";
import { CustomerNoticesModule } from "./customer-notices/customer-notices.module";
import { CustomerNoticesService } from "./customer-notices/customer-notices.service";
import { DeliveriesController } from "./deliveries.controller";
import { DeliveriesService } from "./delivery/deliveries.service";
import { DeliveryAttentionSnoozeService } from "./delivery/delivery-attention-snooze.service";
import { DeliveryAttentionController } from "./delivery/delivery-attention.controller";
import { DeliveryBoardSummaryRepository } from "./delivery/delivery-board-summary.repository";
import { DeliveryCarrierService } from "./delivery/delivery-carrier.service";
import { DeliveryCoreModule } from "./delivery/delivery-core.module";
import { DeliveryDetailResponseService } from "./delivery/delivery-detail-response.service";
import { DeliveryDuplicationService } from "./delivery/delivery-duplication.service";
import { DeliveryListResponseService } from "./delivery/delivery-list-response.service";
import { DeliveryListRowsRepository } from "./delivery/delivery-list-rows.repository";
import { DeliveryListRepository } from "./delivery/delivery-list.repository";
import { DeliveryLivePositionsRepository } from "./delivery/delivery-live-positions.repository";
import { DeliveryQueriesService } from "./delivery/delivery-queries.service";
import { DeliveryRosterDriverService } from "./delivery/delivery-roster-driver.service";
import { DriverEquipmentService } from "./driver-progress/driver-equipment.service";
import { DriverProgressService } from "./driver-progress/driver-progress.service";
import { BrokerDriverRequestsController } from "./driver-requests/broker-driver-requests.controller";
import { BrokerDriverRequestsService } from "./driver-requests/broker-driver-requests.service";
import { DeliveryDriverRequestsModule } from "./driver-requests/delivery-driver-requests.module";
import { RequestEmailsModule } from "./email/request-emails.module";
import { StopGeocodingModule } from "./geocoding/stop-geocoding.module";
import { GeofencingModule } from "./geofencing/geofencing.module";
import { DeliveryPlanningModule } from "./planning/delivery-planning.module";
import { DistanceModule } from "./routing/distance.module";
import { DeliveryScheduleController } from "./schedule/delivery-schedule.controller";
import { ScheduleModule } from "./schedule/schedule.module";
import { StopsController } from "./stops/stops.controller";
import { StopsModule } from "./stops/stops.module";
import { TrackingLinksModule } from "./tracking-links/tracking-links.module";
import { TrackingModule } from "./tracking/tracking.module";

/**
 * The deliveries feature: its sub-modules, and the workflows that span
 * several of them (creating, editing, duplicating and closing a delivery,
 * sending a driver request, driver progress, delay notices to the customer)
 * with their controllers.
 */
@Module({
  imports: [
    // Sub-modules, each owning one folder (see README, "Module map").
    DeliveryCoreModule,
    ActivityModule,
    StopsModule,
    GeofencingModule,
    DistanceModule,
    ApproachModule,
    StopGeocodingModule,
    TrackingModule,
    RequestEmailsModule,
    DeliveryDriverRequestsModule,
    CheckInsModule,
    TrackingLinksModule,
    CustomerNoticesModule,
    ScheduleModule,
    // What the workflows below inject from other features.
    ActivityWriterModule,
    CarriersModule,
    CustomersModule,
    RosterDriversModule,
    DeliveryPlanningModule,
  ],
  controllers: [
    // First: `/deliveries/schedule` must be matched before `/deliveries/:id`.
    DeliveryScheduleController,
    DeliveriesController,
    DeliveryAttentionController,
    StopsController,
    BrokerDriverRequestsController,
    CustomerNoticesController,
  ],
  providers: [
    DriverProgressService,
    DriverEquipmentService,
    DeliveryAttentionSnoozeService,
    DeliveryBoardSummaryRepository,
    DeliveryListRepository,
    DeliveryLivePositionsRepository,
    DeliveryListResponseService,
    DeliveryListRowsRepository,
    DeliveriesService,
    DeliveryCarrierService,
    DeliveryRosterDriverService,
    DeliveryDuplicationService,
    DeliveryQueriesService,
    DeliveryDetailResponseService,
    BrokerDriverRequestsService,
    CustomerNoticesService,
  ],
  exports: [
    ActivityWriterModule,
    BrokerDriverRequestsService,
    // The attention scan sends automatic delay notices.
    CustomerNoticesService,
    DriverProgressService,
    DriverEquipmentService,
    DeliveriesService,
    TrackingModule,
    StopGeocodingModule,
    DeliveryDriverRequestsModule,
    CheckInsModule,
  ],
})
export class DeliveriesModule {}
