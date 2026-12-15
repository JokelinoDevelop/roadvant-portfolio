import { Module } from "@nestjs/common";

import { ActivityWriterModule } from "../activity/activity-writer.module";
import { AccessorialDecisionsService } from "./accessorial-decisions.service";
import { AccessorialsController } from "./accessorials.controller";
import { AccessorialsRepository } from "./accessorials.repository";
import { DeliveryAccessorialsReadService } from "./delivery-accessorials-read.service";
import { CarrierDetentionService } from "./detention/carrier-detention.service";
import { DetentionService } from "./detention/detention.service";
import { LumperAccessorialsService } from "./lumper-accessorials.service";
import { AccessorialSettingsController } from "./settings/accessorial-settings.controller";
import { AccessorialSettingsRepository } from "./settings/accessorial-settings.repository";

/**
 * Detention and lumper charges: automatic detention from stop taps, lumper
 * charges from driver receipts, detention owed to the carrier, broker
 * review, and organization defaults.
 * Imported by the deliveries module (milestone writes) and the proof module
 * (receipts); it imports neither, and shares their activity writer and
 * trip samples through small modules.
 */
@Module({
  imports: [ActivityWriterModule],
  controllers: [AccessorialsController, AccessorialSettingsController],
  providers: [
    AccessorialsRepository,
    AccessorialSettingsRepository,
    AccessorialDecisionsService,
    DeliveryAccessorialsReadService,
    DetentionService,
    CarrierDetentionService,
    LumperAccessorialsService,
  ],
  exports: [DetentionService, LumperAccessorialsService],
})
export class AccessorialsModule {}
