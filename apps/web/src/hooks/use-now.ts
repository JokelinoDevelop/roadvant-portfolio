import { useCallback, useSyncExternalStore } from "react";

/**
 * The current time truncated to `intervalMs`, refreshed on each boundary so
 * relative labels ("in 1 h 21 m", "4 min ago") stay current.
 *
 * Returns `null` on the server and during hydration: the server's clock and
 * the browser's differ, so time-relative text would never hydrate cleanly.
 * Callers render a time-independent fallback until the first client value.
 */
export function useNow(intervalMs: number): number | null {
  const subscribe = useCallback(
    (onTick: () => void) => {
      let timer: ReturnType<typeof setTimeout>;

      const scheduleNextTick = () => {
        timer = setTimeout(
          () => {
            onTick();
            scheduleNextTick();
          },
          intervalMs - (Date.now() % intervalMs)
        );
      };

      scheduleNextTick();

      return () => clearTimeout(timer);
    },
    [intervalMs]
  );

  // Truncating keeps the snapshot stable between ticks, as React requires.
  // One clock read: two could straddle a millisecond and never truncate.
  const getSnapshot = () => {
    const nowMs = Date.now();

    return nowMs - (nowMs % intervalMs);
  };

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

function getServerSnapshot() {
  return null;
}
