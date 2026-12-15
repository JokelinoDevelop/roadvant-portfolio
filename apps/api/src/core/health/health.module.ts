import { Module } from "@nestjs/common";
import { TerminusModule } from "@nestjs/terminus";

import { env } from "@/env";

import { DatabaseHealthIndicator } from "./database.health";
import { HealthController } from "./health.controller";
import { RedisHealthIndicator } from "./redis.health";

const DEFAULT_PRODUCTION_SHUTDOWN_GRACE_MS = 5000;

@Module({
  controllers: [HealthController],
  imports: [
    // The one `forRoot`: other modules import plain `TerminusModule` for its
    // indicators. On SIGTERM, readiness answers 503 for the grace period
    // before Nest closes the server.
    TerminusModule.forRoot({
      gracefulShutdownTimeoutMs:
        env.SHUTDOWN_GRACE_MS ??
        (env.NODE_ENV === "production"
          ? DEFAULT_PRODUCTION_SHUTDOWN_GRACE_MS
          : 0),
    }),
  ],
  providers: [DatabaseHealthIndicator, RedisHealthIndicator],
})
export class CoreHealthModule {}
