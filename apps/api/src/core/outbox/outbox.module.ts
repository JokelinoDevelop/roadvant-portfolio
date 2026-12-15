import { BullModule } from "@nestjs/bullmq";
import { Global, Module } from "@nestjs/common";
import { OutboxModule, OutboxStorage } from "@nestjs/outbox";
import { fromDrizzle, PostgresOutboxStore } from "@nestjs/outbox/postgres";
import { TerminusModule } from "@nestjs/terminus";

import { DATABASE_CONNECTION } from "@/core/database/database.provider";
import type { DatabaseService } from "@/core/database/database.provider";
import { runsWorkers, workerProviders } from "@/core/queue/worker-providers";
import { env } from "@/env";

import { OutboxDeadLetterLogger } from "./outbox-dead-letter.logger";
import {
  OUTBOX_MAINTENANCE_QUEUE,
  OutboxMaintenanceProcessor,
  OutboxMaintenanceScheduler,
} from "./outbox-maintenance";
import { OutboxWriter } from "./outbox-writer.service";
import { OutboxHealthIndicator } from "./outbox.health";

/**
 * The transactional outbox (`@nestjs/outbox`) on Postgres: services record
 * post-commit work with `OutboxWriter` in their own transaction, and the relay
 * hands it to `*.outbox-handler.ts` handlers, which only enqueue BullMQ jobs.
 * The relay runs where workers run. Its tables live in the `nest_outbox`
 * schema, created by a Drizzle migration in production and by the store
 * itself elsewhere (it migrates at startup unless `NODE_ENV=production`).
 *
 * Global, like the database: any service may record post-commit work.
 */
@Global()
@Module({
  imports: [
    OutboxModule.forRoot({
      relay: {
        enabled: runsWorkers() && env.OUTBOX_RELAY === "on",
        pollInterval: "1s",
        lease: "30s",
        publishTimeout: "10s",
      },
      retry: { attempts: 10, backoff: { delay: "1s", maxDelay: "1m" } },
    }),
    BullModule.registerQueue({ name: OUTBOX_MAINTENANCE_QUEUE }),
    TerminusModule,
  ],
  providers: [
    {
      provide: PostgresOutboxStore,
      inject: [DATABASE_CONNECTION, OutboxStorage],
      useFactory: (database: DatabaseService, storage: OutboxStorage) =>
        new PostgresOutboxStore({ executor: fromDrizzle(database) }, storage),
    },
    OutboxWriter,
    OutboxDeadLetterLogger,
    OutboxHealthIndicator,
    ...workerProviders([
      OutboxMaintenanceScheduler,
      OutboxMaintenanceProcessor,
    ]),
  ],
  exports: [OutboxWriter, OutboxHealthIndicator],
})
export class CoreOutboxModule {}
