import { Injectable, Logger } from "@nestjs/common";
import { HealthIndicatorService } from "@nestjs/terminus";

import { GEOFENCE_THRESHOLDS } from "@/geofences/geofence.thresholds";

import { GeofenceSessionsRepository } from "./geofence-sessions.repository";

/**
 * Points of open sessions may wait out a sequence gap (5 minutes) and a busy
 * queue; past this, arrivals and alerts are late and someone should look.
 */
export const EVALUATION_LAG_LIMIT_MS =
  GEOFENCE_THRESHOLDS.sequenceGapGraceMs + 5 * 60_000;

/** Down while the oldest waiting point of an open session is older than the limit. */
@Injectable()
export class GeofenceEvaluationHealthIndicator {
  private readonly logger = new Logger(GeofenceEvaluationHealthIndicator.name);

  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    private readonly sessions: GeofenceSessionsRepository
  ) {}

  async isHealthy(key: string) {
    const indicator = this.healthIndicatorService.check(key);

    try {
      const oldest = await this.sessions.findOldestWaitingPointAt();

      const lagSeconds = oldest
        ? Math.max(0, Math.round((Date.now() - oldest.getTime()) / 1000))
        : 0;

      return lagSeconds * 1000 > EVALUATION_LAG_LIMIT_MS
        ? indicator.down({ lagSeconds })
        : indicator.up({ lagSeconds });
    } catch (error) {
      // The probe is anonymous: the reason goes to the log, not the response.
      this.logger.error(
        "Geofence evaluation lag check failed",
        error instanceof Error ? error.stack : undefined
      );

      return indicator.down({ message: "unreachable" });
    }
  }
}
