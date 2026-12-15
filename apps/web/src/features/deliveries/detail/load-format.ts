import type { DeliveryStop } from "../deliveries.types";
import { isValidStopTimeZone } from "../stops/stop-time";
import type { NumberedStop } from "./next-step/next-step";

const MINUTE_MS = 60_000;

/** "45m", "2h 10m", "11h", "2d 4h": the header's compact durations. */
export function formatCompactDuration(ms: number) {
  const minutes = Math.max(0, Math.round(ms / MINUTE_MS));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (hours === 0) {
    return `${minutes}m`;
  }

  if (hours >= 48) {
    const days = Math.floor(hours / 24);
    const dayHours = hours % 24;

    return dayHours > 0 ? `${days}d ${dayHours}h` : `${days}d`;
  }

  return rest > 0 ? `${hours}h ${String(rest).padStart(2, "0")}m` : `${hours}h`;
}

function zoneOf(stop: Pick<DeliveryStop, "timeZone">) {
  return isValidStopTimeZone(stop.timeZone) ? stop.timeZone : "UTC";
}

/** "9:20 AM" where the stop is. */
export function stopClock(
  value: string | number,
  stop: Pick<DeliveryStop, "timeZone">
) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: zoneOf(stop),
  }).format(new Date(value));
}

/** "9:20 AM MST" where the stop is, labelled with its zone. */
export function stopClockWithZone(
  value: string | number,
  stop: Pick<DeliveryStop, "timeZone">
) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: zoneOf(stop),
    timeZoneName: "short",
  }).format(new Date(value));
}

/** "Nov 23" where the stop is. */
export function stopDay(
  value: string | number,
  stop: Pick<DeliveryStop, "timeZone">
) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: zoneOf(stop),
  }).format(new Date(value));
}

/** "Dallas, TX": the city and region, or the stop's name without them. */
export function stopPlace(stop: DeliveryStop, number: number) {
  return (
    [stop.city, stop.region].filter(Boolean).join(", ") ||
    stop.locationName ||
    `Stop ${number}`
  );
}

/** "Prairie Home Supply": the location name, or the place without one. */
export function stopTitle(stop: DeliveryStop, number: number) {
  return stop.locationName || stopPlace(stop, number);
}

/** The lane as the header's title: first stop's place to the last one's. */
export function laneEnds(ordered: NumberedStop[]) {
  const [first] = ordered;
  const last = ordered.length > 1 ? ordered.at(-1) : undefined;

  return {
    origin: first ? stopPlace(first.stop, first.number) : "Route not planned",
    destination: last ? stopPlace(last.stop, last.number) : null,
  };
}

/** "Pickup" or "Drop-off". */
export function stopKind(stop: Pick<DeliveryStop, "type">) {
  return stop.type === "pickup" ? "Pickup" : "Drop-off";
}

/** The route's driven length through the current stops, in metres; null before routing. */
export function routeMeters(stops: DeliveryStop[]) {
  const legs = stops.flatMap((stop) =>
    stop.legDistanceMeters === null ? [] : [stop.legDistanceMeters]
  );

  return legs.length > 0 && legs.length === stops.length - 1
    ? legs.reduce((sum, leg) => sum + leg, 0)
    : null;
}
