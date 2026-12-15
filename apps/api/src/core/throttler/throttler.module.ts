import { ThrottlerStorageRedisService } from "@nest-lab/throttler-storage-redis";
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";

import { CoreRedisModule } from "@/core/redis/redis.module";
import { REDIS_CONNECTION } from "@/core/redis/redis.provider";
import type { RedisService } from "@/core/redis/redis.provider";
import { env } from "@/env";

import { SessionThrottlerGuard } from "./session-throttler.guard";
import { THROTTLER_OPTIONS } from "./throttler.options";

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      imports: [CoreRedisModule],
      inject: [REDIS_CONNECTION],
      // The shared connection, closed by `CoreRedisModule` at application
      // shutdown. A connection of the storage's own would close on module
      // destroy, before the shutdown grace period, and fail every request
      // still arriving then.
      useFactory: (redis: RedisService) => ({
        errorMessage: "Wow! Slow down. You have hit the rate limit",
        ...(env.NODE_ENV === "production" && {
          storage: new ThrottlerStorageRedisService(redis),
        }),
        throttlers: THROTTLER_OPTIONS,
      }),
    }),
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: SessionThrottlerGuard,
    },
  ],
})
export class CoreThrottlerModule {}
