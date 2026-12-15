import { Controller, Get, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiExcludeEndpoint } from "@nestjs/swagger";
import { HealthCheck, HealthCheckService } from "@nestjs/terminus";
import { SkipThrottle } from "@nestjs/throttler";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";

import { OutboxHealthIndicator } from "../outbox/outbox.health";
import { DatabaseHealthIndicator } from "./database.health";
import { RedisHealthIndicator } from "./redis.health";

// Every named throttler: a bare `@SkipThrottle()` skips only one named "default".
@SkipThrottle({ long: true, medium: true, short: true })
@AllowAnonymous()
// Version-neutral: probes live at `/api/health`, not `/api/v1/health`. What
// supervises the process shouldn't have to follow the API's versioning.
@Controller({ path: "health", version: VERSION_NEUTRAL })
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: DatabaseHealthIndicator,
    private readonly redis: RedisHealthIndicator,
    private readonly outbox: OutboxHealthIndicator
  ) {}

  /**
   * Liveness: is the process up? Deliberately checks nothing else — a
   * dependency being down is not a reason to restart this container.
   */
  @ApiExcludeEndpoint()
  @Get()
  live() {
    return { status: "ok" };
  }

  /**
   * Readiness: can this instance actually serve traffic? Answers 503 when a
   * dependency is unreachable, which is the signal to stop routing to it.
   */
  @ApiExcludeEndpoint()
  @Get("ready")
  @HealthCheck()
  ready() {
    return this.health.check([
      () => this.database.isHealthy("database"),
      () => this.redis.isHealthy("redis"),
      // Information only: always up.
      () => this.outbox.isHealthy("outbox"),
    ]);
  }
}
