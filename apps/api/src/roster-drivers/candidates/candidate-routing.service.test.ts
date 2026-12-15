import { describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import type { RedisService } from "@/core/redis/redis.provider";
import type { RoutingClient } from "@/deliveries/routing/routing.client";

import {
  CANDIDATE_ROUTING_BUDGET_PER_MINUTE,
  CandidateRoutingService,
} from "./candidate-routing.service";

const pickup = { latitude: 41.5, longitude: -88.13 };
const near = { latitude: 41.6, longitude: -87.35 };
const far = { latitude: 33.44, longitude: -112.07 };

/** Redis's cache and counters, kept in a map. */
function fakeRedis() {
  const values = new Map<string, string>();
  const redis = mock<RedisService>();

  function read(keys: unknown[]) {
    return Promise.resolve(
      keys.flat().map((key) => values.get(String(key)) ?? null)
    );
  }

  redis.mget.mockImplementation((...keys) => read(keys));

  redis.incr.mockImplementation((key) => {
    const next = Number(values.get(String(key)) ?? 0) + 1;
    values.set(String(key), String(next));

    return Promise.resolve(next);
  });

  redis.pipeline.mockImplementation(() => {
    const pipeline = mock<ReturnType<RedisService["pipeline"]>>();
    const writes: [string, string][] = [];

    pipeline.set.mockImplementation((key, value) => {
      writes.push([String(key), String(value)]);

      return pipeline;
    });

    pipeline.exec.mockImplementation(() => {
      for (const [key, value] of writes) {
        values.set(key, value);
      }

      return Promise.resolve([]);
    });

    return pipeline;
  });

  return redis;
}

function serviceWith(
  durations: (
    origins: Parameters<RoutingClient["drivingDurationsTo"]>[0]
  ) => Promise<(number | null)[]>
) {
  const routing = mock<RoutingClient>();
  routing.isConfigured.mockReturnValue(true);
  routing.drivingDurationsTo.mockImplementation(durations);

  return {
    routing,
    service: new CandidateRoutingService(routing, fakeRedis()),
  };
}

describe(CandidateRoutingService, () => {
  it("routes only origins not cached, remembering a missing route too", async () => {
    const { routing, service } = serviceWith(() =>
      Promise.resolve([3600, null])
    );

    await expect(
      service.driveSeconds([near, far], pickup)
    ).resolves.toStrictEqual([3600, null]);

    await expect(
      service.driveSeconds([near, far], pickup)
    ).resolves.toStrictEqual([3600, null]);

    expect(routing.drivingDurationsTo).toHaveBeenCalledOnce();
  });

  it("keeps cached drive times when the request for the others fails", async () => {
    const { routing, service } = serviceWith(() => Promise.resolve([3600]));

    await service.driveSeconds([near], pickup);
    routing.drivingDurationsTo.mockRejectedValue(new Error("timed out"));

    await expect(
      service.driveSeconds([near, far], pickup)
    ).resolves.toStrictEqual([3600, null]);
  });

  it("stops asking the provider once the minute's budget is spent", async () => {
    const { routing, service } = serviceWith((origins) =>
      Promise.resolve(origins.map(() => 60))
    );

    for (
      let index = 0;
      index <= CANDIDATE_ROUTING_BUDGET_PER_MINUTE;
      index += 1
    ) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each opening takes its share of the budget in turn.
      await service.driveSeconds(
        [{ latitude: 30 + index, longitude: -90 }],
        pickup
      );
    }

    expect(routing.drivingDurationsTo).toHaveBeenCalledTimes(
      CANDIDATE_ROUTING_BUDGET_PER_MINUTE
    );
  });
});
