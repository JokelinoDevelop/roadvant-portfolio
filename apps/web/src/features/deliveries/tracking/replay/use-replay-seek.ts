import { useSearch } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import type { ReplayClock } from "./replay-clock";
import type { ReplayTimeline } from "./replay-timeline";

/**
 * Moves the replay to the URL's `replayAt` moment (a link from a stop's
 * evidence) once the loaded points cover it. Seeks once per moment, so later
 * point pages or refreshes never pull the scrubber away from the user.
 */
export function useReplaySeek(
  clock: ReplayClock,
  timeline: ReplayTimeline | null
) {
  const { replayAt } = useSearch({ from: "/_protected/deliveries/$id" });
  const seekedTo = useRef<string | null>(null);

  useEffect(() => {
    if (!(replayAt && timeline) || seekedTo.current === replayAt) {
      return;
    }

    const timeMs = Date.parse(replayAt);

    if (timeMs < timeline.startMs || timeMs > timeline.endMs) {
      return;
    }

    seekedTo.current = replayAt;
    clock.seek(timeMs);
  }, [clock, replayAt, timeline]);
}
