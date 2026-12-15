import { BullModule } from "@nestjs/bullmq";
import { Global, Module } from "@nestjs/common";

import { queueConnection } from "./queue.connection";

@Global()
@Module({
  imports: [
    BullModule.forRoot({
      connection: queueConnection,
    }),
  ],
  exports: [BullModule],
})
export class CoreQueueModule {}
