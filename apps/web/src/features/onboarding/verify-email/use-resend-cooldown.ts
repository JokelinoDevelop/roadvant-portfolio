import { useCallback, useEffect, useState } from "react";

/**
 * Seconds left before another code may be sent. Counted from the clock rather
 * than by decrementing, so a throttled background tab still ends on time.
 */
export function useResendCooldown(durationMs: number) {
  const [availableAt, setAvailableAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (availableAt === null) {
      return;
    }

    const timer = setInterval(() => {
      const tickAt = Date.now();

      setNow(tickAt);

      if (tickAt >= availableAt) {
        setAvailableAt(null);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [availableAt]);

  const secondsLeft =
    availableAt === null
      ? 0
      : Math.max(0, Math.ceil((availableAt - now) / 1000));

  const start = useCallback(() => {
    const startedAt = Date.now();

    setNow(startedAt);
    setAvailableAt(startedAt + durationMs);
  }, [durationMs]);

  return { secondsLeft, start };
}
