import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { queueConnection } from "@/core/queue/queue.connection";
import { workerProviders } from "@/core/queue/worker-providers";

import { AuthEmailProcessor } from "./auth-email.processor";
import { AUTH_EMAIL_QUEUE, AuthEmailQueue } from "./auth-email.queue";
import { AuthEmailRepository } from "./auth-email.repository";

@Module({
  imports: [
    BullModule.registerQueue({
      name: AUTH_EMAIL_QUEUE,
      // Producer-only connection (the worker has its own): an auth request
      // must fail fast rather than hang when Redis is down or stops answering.
      connection: {
        ...queueConnection,
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
        connectTimeout: 5000,
        commandTimeout: 3000,
      },
    }),
  ],
  providers: [
    AuthEmailRepository,
    AuthEmailQueue,
    ...workerProviders([AuthEmailProcessor]),
  ],
  exports: [AuthEmailQueue],
})
export class AuthEmailModule {}
