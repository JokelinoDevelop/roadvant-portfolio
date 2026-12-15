import { Module } from "@nestjs/common";

import { CustomersModule } from "@/customers/customers.module";
import { GeofencesModule } from "@/geofences/geofences.module";

import { AccessorialsModule } from "../accessorials/accessorials.module";
import { ActivityWriterModule } from "../activity/activity-writer.module";
import { DeliveryCoreModule } from "../delivery/delivery-core.module";
import { StopWarningsRepository } from "../geofencing/stop-warnings.repository";
import { StopWarningsService } from "../geofencing/stop-warnings.service";
import { MilestonesRepository } from "./milestones.repository";
import { MilestonesService } from "./milestones.service";
import { StopLocationsService } from "./stop-locations.service";
import { StopPlansRepository } from "./stop-plans.repository";
import { StopPlansService } from "./stop-plans.service";

/**
 * Stop plans, stop locations, milestones and stop warnings.
 * StopWarningsService and its repository live in geofencing/ but are
 * registered here: milestones and geofence visits both raise and clear stop
 * warnings, and registering them with geofencing would make stops and
 * geofencing import each other.
 */
@Module({
  imports: [
    DeliveryCoreModule,
    ActivityWriterModule,
    AccessorialsModule,
    GeofencesModule,
    CustomersModule,
  ],
  providers: [
    StopPlansRepository,
    StopPlansService,
    StopLocationsService,
    MilestonesRepository,
    MilestonesService,
    StopWarningsRepository,
    StopWarningsService,
  ],
  exports: [
    StopPlansRepository,
    StopPlansService,
    StopLocationsService,
    MilestonesService,
    StopWarningsService,
  ],
})
export class StopsModule {}
