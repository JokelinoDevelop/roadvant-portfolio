import { Module } from "@nestjs/common";

import { DriverPushTokensController } from "./driver-push-tokens.controller";
import { DriverPushTokensRepository } from "./driver-push-tokens.repository";
import { DriverPushTokensService } from "./driver-push-tokens.service";

/** Push token registration; the push sender reads tokens through the service. */
@Module({
  controllers: [DriverPushTokensController],
  providers: [DriverPushTokensRepository, DriverPushTokensService],
  exports: [DriverPushTokensService],
})
export class DriverPushTokensModule {}
