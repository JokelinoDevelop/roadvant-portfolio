import { Controller, Get, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiExcludeEndpoint } from "@nestjs/swagger";
import { HealthCheck, HealthCheckService } from "@nestjs/terminus";
import { SkipThrottle } from "@nestjs/throttler";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";

import { GeofenceEvaluationHealthIndicator } from "./geofence-evaluation.health";

/**
 * For monitoring, not readiness: a backlog is shared by every instance, so
 * it is no reason to stop routing traffic to this one. Reports only the lag.
 */
// Every named throttler: a bare `@SkipThrottle()` skips only one named "default".
@SkipThrottle({ long: true, medium: true, short: true })
@AllowAnonymous()
@Controller({ path: "health", version: VERSION_NEUTRAL })
export class GeofenceEvaluationHealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly evaluation: GeofenceEvaluationHealthIndicator
  ) {}

  @ApiExcludeEndpoint()
  @Get("geofencing")
  @HealthCheck()
  geofencing() {
    return this.health.check([
      () => this.evaluation.isHealthy("geofenceEvaluation"),
    ]);
  }
}
