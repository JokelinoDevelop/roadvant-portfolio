import { Module } from "@nestjs/common";

import { DeliveriesModule } from "@/deliveries/deliveries.module";

import { DriverReadsModule } from "../reads/driver-reads.module";
import { DriverRequestSeenRepository } from "./driver-request-seen.repository";
import { DriverRequestSeenService } from "./driver-request-seen.service";
import { DriverRequestsController } from "./driver-requests.controller";

@Module({
  imports: [DriverReadsModule, DeliveriesModule],
  controllers: [DriverRequestsController],
  providers: [DriverRequestSeenRepository, DriverRequestSeenService],
})
export class DriverRequestsModule {}
