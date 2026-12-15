import type { DeliveryListItem } from "../deliveries.types";
import { deliveryWindowState } from "../shared/delivery-window-state";
import { isValidStopTimeZone } from "../stops/stop-time";

type Place = DeliveryListItem["origin"];

/** "Atlanta, GA", or whichever half is known; null with neither. */
export function placeLabel(place: Place) {
  const parts = [place?.city, place?.region].filter(Boolean);

  return parts.length > 0 ? parts.join(", ") : null;
}

/**
 * Whoever drives the load: the own driver, else the requested one. A request
 * sent to a roster driver puts that driver on the load, so their name shows
 * while the request waits; so does a request to an email on the roster. Only
 * an email nobody on the roster has shows as the email.
 */
export function driverName(row: DeliveryListItem) {
  if (row.rosterDriver) {
    return row.rosterDriver.name;
  }

  if (!row.currentRequest) {
    return null;
  }

  const request = row.currentRequest;

  return request.driverName ?? request.rosterDriverName ?? request.email;
}

/**
 * Where the driver's answer stands: a sent request not yet accepted is
 * awaiting a reply, or expired once it can no longer be accepted; null when
 * there is no request or it was accepted.
 */
export function driverReply(row: DeliveryListItem) {
  const request = row.currentRequest;

  if (!request || request.state === "accepted") {
    return null;
  }

  return request.expired ? "expired" : "awaiting";
}

export const driverReplyLabels = {
  awaiting: "Awaiting reply",
  expired: "Request expired",
} as const;

/** A closed delivery's leftover stop is not upcoming. */
export function upcomingStop(row: DeliveryListItem) {
  return row.status === "completed" || row.status === "cancelled"
    ? null
    : row.nextStop;
}

const stopTypeLabels = { dropoff: "Drop", pickup: "Pickup" } as const;

type NextStop = NonNullable<DeliveryListItem["nextStop"]>;

/**
 * When the next stop is due, in words that follow its type: "in 1 h 5 m",
 * "late 42 m", "on site 38 m", "window open", or for a later day the day and
 * the hour its window opens, "Mon 8:00 AM". Null without the client clock
 * (SSR, hydration).
 */
export function nextStopWhen(stop: NextStop, now: number | null) {
  if (now === null) {
    return null;
  }

  const { tone, label } = deliveryWindowState(stop, now);

  if (tone === "unscheduled") {
    return "not scheduled";
  }

  if (tone === "open") {
    return "window open";
  }

  if (tone === "later") {
    return laterDayAndTime(label, stop);
  }

  return `${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

/**
 * "tomorrow 8:00 AM", "Mon 8:00 AM", "Dec 12 8:00 AM": the day as the window
 * state names it, with the hour the window opens on the stop's own clock.
 */
function laterDayAndTime(day: string, stop: NextStop) {
  const dayLabel =
    day === "Today" || day === "Tomorrow" ? day.toLowerCase() : day;

  if (stop.appointmentStart === null) {
    return dayLabel;
  }

  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    // The API validated the zone; an older browser's Intl may still lack it.
    timeZone: isValidStopTimeZone(stop.timeZone) ? stop.timeZone : "UTC",
  }).format(Date.parse(stop.appointmentStart));

  return `${dayLabel} ${time}`;
}

/**
 * The next stop's timing led by its type: "Pickup in 1 h 5 m", "Drop late
 * 1 h 20 m", or just "On site 38 m". Only the type before the client clock.
 */
export function nextStopTiming(stop: NextStop, now: number | null) {
  const type = stopTypeLabels[stop.type];

  if (now === null) {
    return type;
  }

  const { tone, label } = deliveryWindowState(stop, now);

  return tone === "onsite" ? label : `${type} ${nextStopWhen(stop, now)}`;
}
