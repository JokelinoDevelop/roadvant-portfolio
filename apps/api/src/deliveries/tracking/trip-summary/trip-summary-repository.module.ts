import { Module } from "@nestjs/common";

import { TripSummaryRepository } from "./trip-summary.repository";

/** Recorded samples and stop visits, shared by the trip summary and accessorial evidence. */
@Module({
  providers: [TripSummaryRepository],
  exports: [TripSummaryRepository],
})
export class TripSummaryRepositoryModule {}
