export const MINUTE_MS = 60_000;

/**
 * Simulated time running `speed` times faster than real time from one real
 * instant. The simulation advances in whole simulated minutes; minute `n`
 * happens at a fixed real instant, so a slow API call delays the minutes
 * behind it without changing what happens in them.
 *
 * The API only accepts real timestamps (it stamps taps with server time and
 * refuses fixes from the future), so everything sent to it uses `realAt`.
 */
export type SimClock = {
  speed: number;
  startedAt: Date;
  /** The real instant simulated minute `minute` happens. */
  realAt: (minute: number) => Date;
  /** The simulated instant of minute `minute`, for the log. */
  simAt: (minute: number) => Date;
  /** The last simulated minute that has already happened at `realNow`. */
  minuteAt: (realNow: Date) => number;
};

export function createSimClock(startedAt: Date, speed: number): SimClock {
  if (!(speed > 0)) {
    throw new Error("The simulation speed must be above zero");
  }

  const start = startedAt.getTime();

  return {
    speed,
    startedAt,
    realAt: (minute) => new Date(start + (minute * MINUTE_MS) / speed),
    simAt: (minute) => new Date(start + minute * MINUTE_MS),
    minuteAt: (realNow) =>
      Math.floor(((realNow.getTime() - start) * speed) / MINUTE_MS),
  };
}

/** `+hh:mm` since the simulation began, for the log. */
export function formatElapsed(minute: number): string {
  const hours = Math.floor(minute / 60);
  const minutes = minute % 60;

  return `+${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}
