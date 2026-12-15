import { Injectable, Logger } from "@nestjs/common";
import { HealthIndicatorService } from "@nestjs/terminus";

import { InjectRedis } from "../redis/redis.provider";
import type { RedisService } from "../redis/redis.provider";

@Injectable()
export class RedisHealthIndicator {
  private readonly logger = new Logger(RedisHealthIndicator.name);

  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    @InjectRedis() private readonly redis: RedisService
  ) {}

  async isHealthy(key: string) {
    const indicator = this.healthIndicatorService.check(key);

    try {
      await this.redis.ping();

      return indicator.up();
    } catch (error) {
      // The probe is anonymous: the reason goes to the log, not the response.
      this.logger.error(
        "Redis readiness check failed",
        error instanceof Error ? error.stack : undefined
      );

      return indicator.down({ message: "unreachable" });
    }
  }
}
