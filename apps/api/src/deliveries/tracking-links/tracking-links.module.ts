import { Module } from "@nestjs/common";

import { ActivityWriterModule } from "../activity/activity-writer.module";
import { PublicTrackingController } from "./public-tracking.controller";
import { PublicTrackingRepository } from "./public-tracking.repository";
import { PublicTrackingService } from "./public-tracking.service";
import { TrackingLinksController } from "./tracking-links.controller";
import { TrackingLinksRepository } from "./tracking-links.repository";
import { TrackingLinksService } from "./tracking-links.service";

/**
 * Public tracking links: brokers create and revoke them, anyone with the URL
 * reads the delivery's progress.
 */
@Module({
  imports: [ActivityWriterModule],
  controllers: [TrackingLinksController, PublicTrackingController],
  providers: [
    TrackingLinksRepository,
    TrackingLinksService,
    PublicTrackingRepository,
    PublicTrackingService,
  ],
  // Delay notices make a link per recipient and send it in their own mail.
  exports: [TrackingLinksService],
})
export class TrackingLinksModule {}
