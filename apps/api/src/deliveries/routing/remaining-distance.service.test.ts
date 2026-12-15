import { beforeEach, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";
import type { MockProxy } from "vitest-mock-extended";

import { ApproachAlertsService } from "../approach/approach-alerts.service";
import { RouteCorridorRepository } from "../geofencing/route-corridor.repository";
import type { MovementSample } from "../tracking/trip-summary/trip-movement";
import { RemainingDistanceRepository } from "./remaining-distance.repository";
import { RemainingDistanceService } from "./remaining-distance.service";
import { routeKey } from "./route-key";
import { RoutingUnavailableError } from "./routing-unavailable.error";
import { RoutingClient } from "./routing.client";

const capturedAt = new Date("2026-11-10T12:00:00Z");
const latestPoint = { latitude: 35.1, longitude: -86.2, capturedAt };
const lastDepartureAt = new Date("2026-11-10T11:00:00Z");

const nextStop = {
  id: "stop-1",
  position: 1,
  latitude: 41.5,
  longitude: -88.13,
};

/** About 22 km north of the next stop. */
const pastTheStop = {
  latitude: nextStop.latitude + 0.2,
  longitude: nextStop.longitude,
  capturedAt,
};

/** A stay at the stop of `minutes`, then a point far away. */
function visitThenLeave(minutes: number): MovementSample[] {
  const at = (offsetMinutes: number, latitude: number) => ({
    sessionId: "session-1",
    capturedAt: new Date(capturedAt.getTime() + offsetMinutes * 60_000),
    latitude,
    longitude: nextStop.longitude,
    accuracy: 5,
  });

  return [
    at(0, nextStop.latitude),
    at(minutes, nextStop.latitude),
    at(minutes + 10, pastTheStop.latitude),
  ];
}

describe(RemainingDistanceService, () => {
  let repository: ReturnType<typeof mock<RemainingDistanceRepository>>;
  let routing: ReturnType<typeof mock<RoutingClient>>;
  let service: RemainingDistanceService;
  let approachAlerts: MockProxy<ApproachAlertsService>;
  let corridors: MockProxy<RouteCorridorRepository>;

  beforeEach(() => {
    repository = mock<RemainingDistanceRepository>();
    routing = mock<RoutingClient>();

    repository.findRouteTarget.mockResolvedValue({
      latestPoint,
      nextStop,
      sessionId: "session-1",
      autoStopProgressEnabled: false,
      lastDepartureAt: null,
    });

    repository.findVisitSamples.mockResolvedValue([]);
    routing.isConfigured.mockReturnValue(true);

    approachAlerts = mock<ApproachAlertsService>();
    repository.recordRoute.mockResolvedValue(true);

    corridors = mock<RouteCorridorRepository>();
    corridors.needsLegRoute.mockResolvedValue(false);

    service = new RemainingDistanceService(
      repository,
      routing,
      approachAlerts,
      corridors
    );
  });

  it("routes from the latest point to the next stop and stores what the ETA needs", async () => {
    routing.drivingRoute.mockResolvedValue({
      distanceMeters: 341_000,
      durationSeconds: 12_600,
      legDistancesMeters: [341_000],
    });

    await service.compute("delivery-1");

    expect(routing.drivingRoute).toHaveBeenCalledExactlyOnceWith(
      routeKey([latestPoint, nextStop]),
      { path: false }
    );

    // The leg already has its corridor: a refresh never replaces it.
    expect(corridors.storeLegRoute).not.toHaveBeenCalled();

    expect(repository.recordRoute).toHaveBeenCalledExactlyOnceWith(
      "session-1",
      "stop-1",
      {
        stopId: "stop-1",
        stopLatitude: nextStop.latitude,
        stopLongitude: nextStop.longitude,
        pointAt: capturedAt,
        distanceMeters: 341_000,
        durationSeconds: 12_600,
      }
    );

    expect(repository.recordUnmarkedVisit).toHaveBeenCalledExactlyOnceWith(
      "session-1",
      "stop-1",
      null
    );
  });

  it("stores the road as the leg's corridor when a leg starts, or none without one", async () => {
    corridors.needsLegRoute.mockResolvedValue(true);

    routing.drivingRoute.mockResolvedValueOnce({
      distanceMeters: 341_000,
      durationSeconds: 12_600,
      legDistancesMeters: [341_000],
      encodedPath: "_p~iF~ps|U_ulLnnqC",
    });

    await service.compute("delivery-1");

    expect(routing.drivingRoute).toHaveBeenLastCalledWith(
      routeKey([latestPoint, nextStop]),
      { path: true }
    );

    expect(corridors.storeLegRoute).toHaveBeenLastCalledWith(
      "session-1",
      "stop-1",
      "_p~iF~ps|U_ulLnnqC"
    );

    routing.drivingRoute.mockResolvedValueOnce(null);
    await service.compute("delivery-1");

    expect(corridors.storeLegRoute).toHaveBeenLastCalledWith(
      "session-1",
      "stop-1",
      null
    );
  });

  it("hands a stored route's duration to approach alerts, but not a skipped one", async () => {
    routing.drivingRoute.mockResolvedValue({
      distanceMeters: 20_000,
      durationSeconds: 1200,
      legDistancesMeters: [20_000],
    });

    await service.compute("delivery-1");

    repository.recordRoute.mockResolvedValue(false);
    await service.compute("delivery-1");

    expect(approachAlerts.afterRouteStored).toHaveBeenCalledExactlyOnceWith(
      "delivery-1",
      "stop-1",
      1200
    );
  });

  it("keeps the previous route when routing fails", async () => {
    routing.drivingRoute.mockRejectedValue(
      new RoutingUnavailableError("503", 503)
    );

    await service.compute("delivery-1");

    expect(repository.recordRoute).not.toHaveBeenCalled();
  });

  it("clears the route and visit when there is no next stop or it cannot be placed", async () => {
    repository.findRouteTarget.mockResolvedValueOnce({
      latestPoint,
      nextStop: null,
      sessionId: "session-1",
      autoStopProgressEnabled: false,
      lastDepartureAt: null,
    });

    await service.compute("delivery-1");

    repository.findRouteTarget.mockResolvedValueOnce({
      latestPoint,
      nextStop: { id: "stop-1", position: 1, latitude: null, longitude: null },
      sessionId: "session-1",
      autoStopProgressEnabled: false,
      lastDepartureAt: null,
    });

    await service.compute("delivery-1");

    expect(routing.drivingRoute).not.toHaveBeenCalled();

    expect(repository.clearNextStop.mock.calls).toStrictEqual([
      ["session-1"],
      ["session-1"],
    ]);

    expect(repository.recordRoute).not.toHaveBeenCalled();
  });

  it("does nothing before the session's first point", async () => {
    repository.findRouteTarget.mockResolvedValue(null);

    await service.compute("delivery-1");

    expect(repository.recordRoute).not.toHaveBeenCalled();
    expect(repository.recordUnmarkedVisit).not.toHaveBeenCalled();
    expect(repository.clearNextStop).not.toHaveBeenCalled();
  });

  describe("unmarked visit", () => {
    beforeEach(() => {
      repository.findRouteTarget.mockResolvedValue({
        latestPoint: pastTheStop,
        nextStop,
        sessionId: "session-1",
        autoStopProgressEnabled: false,
        lastDepartureAt,
      });

      repository.findVisitSamples.mockResolvedValue(visitThenLeave(8));
    });

    it("flags the next stop when the driver dwelt there and drove far away", async () => {
      routing.drivingRoute.mockResolvedValue({
        distanceMeters: 30_000,
        durationSeconds: 1800,
        legDistancesMeters: [30_000],
      });

      await service.compute("delivery-1");

      // Only points since the previous stop was departed count as this visit.
      expect(repository.findVisitSamples).toHaveBeenCalledExactlyOnceWith(
        "session-1",
        {
          id: "stop-1",
          latitude: nextStop.latitude,
          longitude: nextStop.longitude,
        },
        lastDepartureAt
      );

      expect(repository.recordUnmarkedVisit).toHaveBeenCalledExactlyOnceWith(
        "session-1",
        "stop-1",
        { pointAt: capturedAt, stopId: "stop-1" }
      );
    });

    it("still flags it when routing fails or no provider is configured", async () => {
      routing.drivingRoute.mockRejectedValue(
        new RoutingUnavailableError("503", 503)
      );

      await service.compute("delivery-1");

      routing.isConfigured.mockReturnValue(false);

      await service.compute("delivery-1");

      expect(repository.recordUnmarkedVisit.mock.calls).toStrictEqual([
        ["session-1", "stop-1", { pointAt: capturedAt, stopId: "stop-1" }],
        ["session-1", "stop-1", { pointAt: capturedAt, stopId: "stop-1" }],
      ]);

      expect(routing.drivingRoute).toHaveBeenCalledOnce();
      expect(repository.recordRoute).not.toHaveBeenCalled();
    });

    it("leaves the hint to organizations without automatic arrivals", async () => {
      repository.findRouteTarget.mockResolvedValue({
        latestPoint: pastTheStop,
        nextStop,
        sessionId: "session-1",
        autoStopProgressEnabled: true,
        lastDepartureAt,
      });

      await service.compute("delivery-1");

      expect(repository.findVisitSamples).not.toHaveBeenCalled();

      expect(repository.recordUnmarkedVisit).toHaveBeenCalledExactlyOnceWith(
        "session-1",
        "stop-1",
        null
      );
    });
  });

  it("does not read the track while the driver is still near the stop", async () => {
    routing.drivingRoute.mockResolvedValue(null);

    repository.findRouteTarget.mockResolvedValue({
      latestPoint: {
        latitude: nextStop.latitude + 0.001,
        longitude: nextStop.longitude,
        capturedAt,
      },
      nextStop,
      sessionId: "session-1",
      autoStopProgressEnabled: false,
      lastDepartureAt,
    });

    await service.compute("delivery-1");

    expect(repository.findVisitSamples).not.toHaveBeenCalled();

    expect(repository.recordUnmarkedVisit).toHaveBeenCalledExactlyOnceWith(
      "session-1",
      "stop-1",
      null
    );
  });
});
