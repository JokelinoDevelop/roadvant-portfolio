/** "9:20 AM MST, Wed, Nov 25": a moment as the people at the stop read it. */
export function formatNoticeEta(at: Date, timeZone: string) {
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  }).format(at);

  const day = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone,
  }).format(at);

  return `${time}, ${day}`;
}

/** "6:00–8:00 AM MST", or the one end set; null without a window. */
export function formatNoticeWindow(
  start: Date | null,
  end: Date | null,
  timeZone: string
) {
  const clock = (value: Date, withZone: boolean) =>
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
      timeZoneName: withZone ? "short" : undefined,
    }).format(value);

  if (start && end) {
    const [startTime, startMeridiem] = clock(start, false).split(" ");
    const endClock = clock(end, true);

    return endClock.split(" ")[1] === startMeridiem
      ? `${startTime}–${endClock}`
      : `${startTime} ${startMeridiem}–${endClock}`;
  }

  const only = start ?? end;

  return only ? clock(only, true) : null;
}

/** City and region, as the public tracking page names a stop. */
export function noticeStopPlace(stop: {
  city: string | null;
  region: string | null;
}) {
  return [stop.city, stop.region].filter(Boolean).join(", ") || "the stop";
}
