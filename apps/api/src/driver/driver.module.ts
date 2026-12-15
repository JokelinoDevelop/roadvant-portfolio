import { Module } from "@nestjs/common";

import { DriverCheckInsModule } from "./check-ins/driver-check-ins.module";
import { DriverDeliveriesModule } from "./deliveries/driver-deliveries.module";
import { DriverDocumentsModule } from "./documents/driver-documents.module";
import { DriverMessagesModule } from "./messages/driver-messages.module";
import { DriverProofModule } from "./proof/driver-proof.module";
import { DriverPushTokensModule } from "./push/driver-push-tokens.module";
import { DriverRequestsModule } from "./requests/driver-requests.module";
import { DriverStatsModule } from "./stats/driver-stats.module";
import { DriverTrackingModule } from "./tracking/driver-tracking.module";

@Module({
  imports: [
    DriverRequestsModule,
    DriverDeliveriesModule,
    DriverProofModule,
    DriverDocumentsModule,
    DriverMessagesModule,
    DriverStatsModule,
    DriverTrackingModule,
    DriverPushTokensModule,
    DriverCheckInsModule,
  ],
})
export class DriverModule {}
