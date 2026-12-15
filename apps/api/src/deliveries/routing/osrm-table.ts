import { z } from "zod";

import { lngLat, toDrivingDurations } from "./driving-durations";
import type { RoutingCoordinates } from "./driving-durations";
import { RoutingUnavailableError } from "./routing-unavailable.error";

const tableResponseSchema = z.object({
  code: z.string(),
  durations: z.array(z.array(z.number().nonnegative().nullable())).optional(),
});

/**
 * Car drive times from each origin to one destination, in a single OSRM
 * `table` request. Throws when OSRM cannot answer.
 */
export async function osrmDrivingDurations(
  baseUrl: string,
  origins: readonly RoutingCoordinates[],
  destination: RoutingCoordinates,
  timeoutMs: number
): Promise<(number | null)[]> {
  const coordinates = [...origins, destination]
    .map((point) => lngLat(point).join(","))
    .join(";");

  const url = new URL(`table/v1/driving/${coordinates}`, baseUrl);
  url.searchParams.set("sources", origins.map((_, index) => index).join(";"));
  url.searchParams.set("destinations", String(origins.length));
  url.searchParams.set("annotations", "duration");

  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });

  const body = tableResponseSchema.safeParse(
    await response.json().catch(() => null)
  );

  if (!response.ok || !body.success || body.data.code !== "Ok") {
    throw new RoutingUnavailableError(
      `table ${response.status} ${body.success ? body.data.code : ""}`.trim(),
      response.status
    );
  }

  const durations = toDrivingDurations(
    (body.data.durations ?? []).map((row) => row[0] ?? null),
    origins.length
  );

  if (!durations) {
    throw new RoutingUnavailableError("table shape", response.status);
  }

  return durations;
}
