const DAY_MS = 24 * 60 * 60_000;

/** A calendar day the board can be narrowed to, as its URL value and its name. */
export type BoardDay = { value: string; label: string };

/** How many days ahead the Next stop filter offers, tomorrow first. */
const DAYS_AHEAD = 6;

/** Today's date ("2026-12-03") on the calendar of `timeZone`. */
export function localDay(now: number, timeZone: string) {
  // en-CA writes a date as year-month-day.
  return new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric",
  }).format(now);
}

/** Calendar dates carry no zone: they are counted as UTC midnights. */
function dayNumber(day: string) {
  return Date.parse(`${day}T00:00:00.000Z`) / DAY_MS;
}

/**
 * "Tomorrow", "Today" or "Yesterday" against the organization's calendar,
 * else "Sat, Dec 5". Without the client clock (SSR, hydration) the date
 * alone, so server and client agree.
 */
export function boardDayLabel(
  day: string,
  now: number | null,
  timeZone: string
) {
  const date = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    weekday: "short",
  }).format(dayNumber(day) * DAY_MS);

  if (now === null) {
    return date;
  }

  const daysAway = dayNumber(day) - dayNumber(localDay(now, timeZone));

  if (daysAway === 1) {
    return "Tomorrow";
  }

  if (daysAway === 0) {
    return "Today";
  }

  return daysAway === -1 ? "Yesterday" : date;
}

/**
 * The days after today on the organization's calendar, tomorrow first. Today
 * itself is the board's Today tab.
 */
export function upcomingBoardDays(now: number, timeZone: string): BoardDay[] {
  const today = dayNumber(localDay(now, timeZone));

  return Array.from({ length: DAYS_AHEAD }, (_, index) => {
    const value = new Date((today + index + 1) * DAY_MS)
      .toISOString()
      .slice(0, 10);

    return { label: boardDayLabel(value, now, timeZone), value };
  });
}
