import { useEffect, useState, useSyncExternalStore } from "react";

import { createReplayClock } from "./replay-clock";
import type { ReplayClock } from "./replay-clock";
import type { ReplayTimeline } from "./replay-timeline";

/**
 * One replay clock for the component's lifetime, kept in step with the
 * loaded history (live refreshes extend it) and paused on unmount.
 */
export function useReplayClock(timeline: ReplayTimeline | null) {
  // oxlint-disable-next-line react/hook-use-state -- One clock for the component's lifetime; it is never replaced.
  const [clock] = useState(() => {
    const replayClock = createReplayClock();
    replayClock.setTimeline(timeline);

    return replayClock;
  });

  useEffect(() => {
    clock.setTimeline(timeline);
  }, [clock, timeline]);

  useEffect(() => () => clock.pause(), [clock]);

  return clock;
}

/** Re-renders the caller on every clock change, up to once per frame. */
export function useReplayState(clock: ReplayClock) {
  return useSyncExternalStore(clock.subscribe, clock.getState, clock.getState);
}
