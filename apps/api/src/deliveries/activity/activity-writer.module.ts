import { Module } from "@nestjs/common";

import { ActivityWriterRepository } from "./activity-writer.repository";

/**
 * The one activity writer shared by the delivery modules, so every writer of
 * timeline events uses the same instance (tests replace it in one place).
 */
@Module({
  providers: [ActivityWriterRepository],
  exports: [ActivityWriterRepository],
})
export class ActivityWriterModule {}
