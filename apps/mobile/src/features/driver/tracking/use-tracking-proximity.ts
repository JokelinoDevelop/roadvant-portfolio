import { useInfiniteQuery, useQueries } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";

import { logger } from "@/lib/logger";

import { useNow } from "../appointments/use-now";
import { driverQueries } from "../driver.queries";
import {
  isPickupToday,
  proximityRegions,
  pruneToRegions,
} from "./tracking-proximity";
import type { ProximityRegion } from "./tracking-proximity";
import { proximityEventDeps } from "./tracking-proximity-deps";
import { syncSamplingProfile } from "./tracking-proximity-events";
import { proximityNative } from "./tracking-proximity-native";

/** "Today" is re-read this often, so tomorrow's pickups start being watched. */
const DAY_CHECK_MS = 15 * 60_000;

async function watch(regions: ProximityRegion[]) {
  try {
    const watched = await proximityNative.watchRegions(regions);
    const deps = await proximityEventDeps();
    const now = Date.now();

    // Departed stops drop out of the regions; forget them (keeping a short linger).
    deps.proximity.saveState(
      pruneToRegions(deps.proximity.state(), watched ? regions : [], now)
    );

    await syncSamplingProfile(deps, now);
  } catch (error) {
    // Region monitoring only assists; tracking itself is unaffected.
    logger.warn("Could not update the watched delivery regions", error);
  }
}

/**
 * Keeps the OS watching the right places for the signed-in driver: the stops
 * of the delivery being recorded, or else today's first pickups of loads not
 * started yet. Mounted once in the signed-in layout; reads the driver's
 * active deliveries and the detail of the few that matter.
 */
export function useTrackingProximity(userId: string) {
  const now = useNow(DAY_CHECK_MS).getTime();

  const active = useInfiniteQuery({
    ...driverQueries.list(userId, "active"),
    enabled: !!userId,
  });

  const items = useMemo(
    () => active.data?.pages.flatMap((page) => page.data) ?? [],
    [active.data]
  );

  const recording = items.find(
    (item) => item.tracking !== null && item.tracking.endedAt === null
  );

  const candidateIds = recording
    ? [recording.id]
    : items
        .filter(
          (item) =>
            item.startedAt === null &&
            item.pickup !== null &&
            isPickupToday(item.pickup, now)
        )
        .map((item) => item.id);

  const details = useQueries({
    queries: candidateIds.map((requestId) => ({
      ...driverQueries.detail(userId, "deliveries", requestId),
      enabled: !!userId,
    })),
  });

  const loaded = details.flatMap((detail) =>
    detail.data ? [detail.data] : []
  );

  const [recordingDetail] = recording ? loaded : [];

  const regions = proximityRegions({
    recording: recordingDetail
      ? { requestId: recordingDetail.id, stops: recordingDetail.stops }
      : null,
    upcoming: recording
      ? []
      : loaded.flatMap((detail) => {
          const [pickup] = detail.stops;

          return pickup
            ? [
                {
                  requestId: detail.id,
                  coordinates: pickup.coordinates,
                  appointmentStart: pickup.appointmentStart,
                  timeZone: pickup.timeZone,
                },
              ]
            : [];
        }),
    now,
  });

  // Re-registers only when the regions themselves change, not on every render.
  const registered = useRef<string | null>(null);
  const ready = !!userId && active.isSuccess;

  useEffect(() => {
    const signature = JSON.stringify(regions);

    if (!ready || registered.current === signature) {
      return;
    }

    registered.current = signature;
    void watch(regions);
  });
}
