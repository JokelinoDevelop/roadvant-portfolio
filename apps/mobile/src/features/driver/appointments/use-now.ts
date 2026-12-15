import { useEffect, useState } from "react";

/** The current time, refreshed on an interval for countdowns. */
export function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);

    return () => clearInterval(timer);
  }, [intervalMs]);

  return now;
}
