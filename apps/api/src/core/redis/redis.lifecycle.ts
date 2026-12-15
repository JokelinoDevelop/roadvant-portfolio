import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationShutdown } from "@nestjs/common";

import { InjectRedis } from "./redis.provider";
import type { RedisService } from "./redis.provider";

/**
 * Closes the Redis connection when the app shuts down.
 *
 * Without it the socket stays open past `SIGTERM` and the process lingers
 * instead of exiting.
 *
 * Requires `enableShutdownHooks()` in `main.ts`.
 */
@Injectable()
export class RedisLifecycle implements OnApplicationShutdown {
  private readonly logger = new Logger(RedisLifecycle.name);

  constructor(@InjectRedis() private readonly redis: RedisService) {}

  async onApplicationShutdown() {
    try {
      await this.redis.quit();
      this.logger.log("Redis connection closed");
    } catch (error) {
      // Best-effort: a connection that is already gone must not stop the rest
      // of the teardown.
      this.logger.warn(`Redis did not close cleanly: ${String(error)}`);
    }
  }
}
