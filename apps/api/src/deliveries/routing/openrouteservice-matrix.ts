import { z } from "zod";

import { lngLat, toDrivingDurations } from "./driving-durations";
import type { RoutingCoordinates } from "./driving-durations";
import { RoutingUnavailableError } from "./routing-unavailable.error";

const matrixResponseSchema = z.object({
  durations: z.array(z.array(z.number().nonnegative().nullable())),
});

/**
 * Heavy-goods-vehicle drive times from each origin to one destination, in a
 * single OpenRouteService `matrix` request. Throws when the service cannot
 * answer (including rate limits).
 */
export async function openRouteServiceDrivingDurations(
  baseUrl: string,
  apiKey: string,
  origins: readonly RoutingCoordinates[],
  destination: RoutingCoordinates,
  timeoutMs: number
): Promise<(number | null)[]> {
  const response = await fetch(new URL("v2/matrix/driving-hgv", baseUrl), {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      locations: [...origins, destination].map(lngLat),
      sources: origins.map((_, index) => index),
      destinations: [origins.length],
      metrics: ["duration"],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const body = matrixResponseSchema.safeParse(
    await response.json().catch(() => null)
  );

  if (!response.ok || !body.success) {
    throw new RoutingUnavailableError(
      `matrix HTTP ${response.status}`,
      response.status
    );
  }

  const durations = toDrivingDurations(
    body.data.durations.map((row) => row[0] ?? null),
    origins.length
  );

  if (!durations) {
    throw new RoutingUnavailableError("matrix shape", response.status);
  }

  return durations;
}
