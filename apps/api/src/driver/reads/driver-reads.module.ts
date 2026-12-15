import { Module } from "@nestjs/common";

import { DriverReadsRepository } from "./driver-reads.repository";
import { DriverReadsService } from "./driver-reads.service";

@Module({
  providers: [DriverReadsRepository, DriverReadsService],
  exports: [DriverReadsService],
})
export class DriverReadsModule {}
