import { Injectable, Logger } from "@nestjs/common";

import { ApproachAlertsService } from "../approach/approach-alerts.service";
import { RouteCorridorRepository } from "../geofencing/route-corridor.repository";
import { RemainingDistanceRepository } from "./remaining-distance.repository";
import type { UnmarkedVisit } from "./remaining-distance.repository";
import { routeKey } from "./route-key";
import { RoutingClient } from "./routing.client";
import { hasUnmarkedVisit, isFarFromStop } from "./unmarked-visit";
import type { Position } from "./unmarked-visit";

type PlacedStop = Position & { id: string };

type LatestPoint = Position & { capturedAt: Date };

/**
 * Refreshes what a delivery's open tracking session says about its next
 * stop: whether the driver visited it without tapping arrival (from the
 * track alone), and the driving route from the latest point to it (distance,
 * duration, and the point and stop location they describe), from which
 * readers derive the ETA. When routing fails the previous route stays and
 * ages out for readers; nothing is estimated.
 */
@Injectable()
export class RemainingDistanceService {
  private readonly logger = new Logger(RemainingDistanceService.name);

  constructor(
    private readonly repository: RemainingDistanceRepository,
    private readonly routing: RoutingClient,
    private readonly approachAlerts: ApproachAlertsService,
    private readonly corridors: RouteCorridorRepository
  ) {}

  async compute(deliveryId: string) {
    const target = await this.repository.findRouteTarget(deliveryId);

    if (!target) {
      return;
    }

    const {
      autoStopProgressEnabled,
      lastDepartureAt,
      latestPoint,
      nextStop,
      sessionId,
    } = target;

    // No next stop, or one that cannot be placed: nothing to measure to.
    if (
      nextStop === null ||
      nextStop.latitude === null ||
      nextStop.longitude === null
    ) {
      await this.repository.clearNextStop(sessionId);

      return;
    }

    const stop: PlacedStop = {
      id: nextStop.id,
      latitude: nextStop.latitude,
      longitude: nextStop.longitude,
    };

    // With automatic arrivals the engine records the visit itself; the hint
    // is for organizations that switched detection off.
    await this.repository.recordUnmarkedVisit(
      sessionId,
      stop.id,
      autoStopProgressEnabled
        ? null
        : await this.findUnmarkedVisit(
            sessionId,
            latestPoint,
            stop,
            lastDepartureAt
          )
    );

    await this.refreshRoute(deliveryId, sessionId, latestPoint, stop);
  }

  /**
   * The visit when the driver dwelt at the stop and has driven on without
   * tapping arrival, looking only at points since the previous stop's
   * departure. Points are only read once the driver is far from the stop.
   */
  private async findUnmarkedVisit(
    sessionId: string,
    latestPoint: LatestPoint,
    stop: PlacedStop,
    lastDepartureAt: Date | null
  ): Promise<UnmarkedVisit | null> {
    if (!isFarFromStop(latestPoint, stop)) {
      return null;
    }

    const samples = await this.repository.findVisitSamples(
      sessionId,
      stop,
      lastDepartureAt
    );

    return hasUnmarkedVisit(samples, stop)
      ? { pointAt: latestPoint.capturedAt, stopId: stop.id }
      : null;
  }

  /** Routes to the stop when a provider is configured; a failure keeps the old route. */
  private async refreshRoute(
    deliveryId: string,
    sessionId: string,
    latestPoint: LatestPoint,
    stop: PlacedStop
  ) {
    if (!this.routing.isConfigured()) {
      return;
    }

    const key = routeKey([latestPoint, stop]);

    if (key === null) {
      await this.repository.recordRoute(sessionId, stop.id, null);

      return;
    }

    try {
      // The road itself is fetched only to start a leg's corridor.
      const startsLeg = await this.corridors.needsLegRoute(sessionId, stop.id);
      const route = await this.routing.drivingRoute(key, { path: startsLeg });

      if (startsLeg) {
        await this.corridors.storeLegRoute(
          sessionId,
          stop.id,
          route?.encodedPath ?? null
        );
      }

      const stored = await this.repository.recordRoute(
        sessionId,
        stop.id,
        route && {
          distanceMeters: route.distanceMeters,
          durationSeconds: route.durationSeconds,
          pointAt: latestPoint.capturedAt,
          stopId: stop.id,
          stopLatitude: stop.latitude,
          stopLongitude: stop.longitude,
        }
      );

      if (stored && route) {
        await this.approachAlerts.afterRouteStored(
          deliveryId,
          stop.id,
          route.durationSeconds
        );
      }
    } catch (error) {
      this.logger.warn(
        `Remaining distance for delivery ${deliveryId} failed: ${error instanceof Error ? error.message : "Error"}`
      );
    }
  }
}
