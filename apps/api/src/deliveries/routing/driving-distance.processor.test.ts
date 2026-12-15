import type { Job } from "bullmq";
import { beforeEach, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import { GeocodeStatus } from "@/core/geocoding/geocodable-address";

import { DrivingDistanceProcessor } from "./driving-distance.processor";
import { DrivingDistanceReconciler } from "./driving-distance.reconciler";
import { DrivingDistanceRepository } from "./driving-distance.repository";
import { routeKey } from "./route-key";
import { RoutingUnavailableError } from "./routing-unavailable.error";
import { RoutingClient } from "./routing.client";

const resolved = (latitude: number, longitude: number) => ({
  latitude,
  longitude,
  geocodeStatus: GeocodeStatus.Resolved,
});

const stops = [resolved(33.734, -84.559), resolved(41.5, -88.13)];
const key = routeKey(stops);

function createJob(attemptsMade = 0) {
  return mock<Job<{ deliveryId: string }>>({
    data: { deliveryId: "delivery-1" },
    attemptsMade,
    opts: { attempts: 3 },
  });
}

describe(DrivingDistanceProcessor, () => {
  let distances: ReturnType<typeof mock<DrivingDistanceRepository>>;
  let routing: ReturnType<typeof mock<RoutingClient>>;
  let processor: DrivingDistanceProcessor;

  beforeEach(() => {
    distances = mock<DrivingDistanceRepository>();
    routing = mock<RoutingClient>();
    routing.isConfigured.mockReturnValue(true);

    distances.findRouteState.mockResolvedValue({
      storedRouteKey: null,
      storedRouteIncomplete: false,
      stops,
      awaitingGeocoding: false,
    });

    processor = new DrivingDistanceProcessor(
      distances,
      routing,
      mock<DrivingDistanceReconciler>()
    );
  });

  it("stores the routed distance for the current stop route", async () => {
    const route = {
      distanceMeters: 1_152_000,
      durationSeconds: 41_000,
      legDistancesMeters: [1_152_000],
    };

    routing.drivingRoute.mockResolvedValue(route);

    await processor.process(createJob());

    expect(distances.recordIfCurrent).toHaveBeenCalledExactlyOnceWith(
      "delivery-1",
      key,
      route
    );
  });

  it("recomputes a route stored before leg distances were recorded", async () => {
    distances.findRouteState.mockResolvedValueOnce({
      storedRouteKey: key,
      storedRouteIncomplete: true,
      stops,
      awaitingGeocoding: false,
    });

    routing.drivingRoute.mockResolvedValue({
      distanceMeters: 1_152_000,
      durationSeconds: 41_000,
      legDistancesMeters: [1_152_000],
    });

    await processor.process(createJob());

    expect(routing.drivingRoute).toHaveBeenCalledExactlyOnceWith(key);
  });

  it("waits for geocoding and skips a route it already computed", async () => {
    distances.findRouteState.mockResolvedValueOnce({
      storedRouteKey: null,
      storedRouteIncomplete: false,
      stops: [
        {
          latitude: null,
          longitude: null,
          geocodeStatus: GeocodeStatus.Pending,
        },
      ],
      awaitingGeocoding: true,
    });

    await processor.process(createJob());

    distances.findRouteState.mockResolvedValueOnce({
      storedRouteKey: key,
      storedRouteIncomplete: false,
      stops,
      awaitingGeocoding: false,
    });

    await processor.process(createJob());

    expect(routing.drivingRoute).not.toHaveBeenCalled();
  });

  it("stores null, never a guess, once a refused request exhausts retries", async () => {
    routing.drivingRoute.mockRejectedValue(
      new RoutingUnavailableError("400 TooBig", 400)
    );

    await expect(processor.process(createJob(0))).rejects.toThrow("TooBig");
    expect(distances.recordIfCurrent).not.toHaveBeenCalled();

    await expect(processor.process(createJob(2))).rejects.toThrow("TooBig");

    expect(distances.recordIfCurrent).toHaveBeenCalledExactlyOnceWith(
      "delivery-1",
      key,
      null
    );
  });

  it("leaves an outage, quota or network failure for the reconciler to retry", async () => {
    routing.drivingRoute.mockRejectedValueOnce(
      new RoutingUnavailableError("403 quota", 403)
    );

    await expect(processor.process(createJob(2))).rejects.toThrow("quota");

    routing.drivingRoute.mockRejectedValueOnce(new Error("timeout"));

    await expect(processor.process(createJob(2))).rejects.toThrow("timeout");

    expect(distances.recordIfCurrent).not.toHaveBeenCalled();
  });
});
