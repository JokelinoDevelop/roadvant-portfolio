import { formatMiles } from "@/lib/distance-format";
import { formatMinutes } from "@/lib/metric-format";

import type {
  CandidateFeasibility,
  RosterDriverCandidate,
} from "../roster-drivers.types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Closer than this rounds to 0 mi: the driver is there already. */
const AT_PICKUP_METERS = 800;

function isAtPickup({ distanceMeters }: RosterDriverCandidate) {
  return distanceMeters !== null && distanceMeters < AT_PICKUP_METERS;
}

/** "42 mi away" or "At the pickup"; null when the driver's origin is unknown. */
export function distanceLabel(candidate: RosterDriverCandidate) {
  if (candidate.distanceMeters === null) {
    return null;
  }

  return isAtPickup(candidate)
    ? "At the pickup"
    : `${formatMiles(candidate.distanceMeters)} away`;
}

/** "1h 40m drive", marked "est." unless the routing provider measured it; none at the pickup. */
export function driveLabel(candidate: RosterDriverCandidate) {
  if (candidate.driveSeconds === null || isAtPickup(candidate)) {
    return null;
  }

  const drive = `${formatMinutes(candidate.driveSeconds / 60)} drive`;

  return candidate.driveSource === "routed" ? drive : `${drive} est.`;
}

/**
 * "about 3:40 PM EST", with the day once it is not within the next day.
 * Free-at times are estimates, so they are never shown as exact.
 */
export function approximateTimeLabel(
  value: string,
  timeZone: string,
  now: Date
) {
  const instant = new Date(value);

  const options: Intl.DateTimeFormatOptions = {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  };

  if (instant.getTime() - now.getTime() >= DAY_MS) {
    options.month = "short";
    options.day = "numeric";
  }

  return `about ${new Intl.DateTimeFormat("en-US", options).format(instant)}`;
}

function placeOf({ origin }: RosterDriverCandidate) {
  return [origin.city, origin.region].filter(Boolean).join(" ");
}

/**
 * Where the driver is measured from, in muted text: "last drop, Columbus OH",
 * "finishing CRF-1042 in Springfield OH, about 3:40 PM EST", "home base,
 * Dayton OH" or "Location unknown".
 */
export function originLabel(
  candidate: RosterDriverCandidate,
  timeZone: string,
  now: Date
) {
  const place = placeOf(candidate);
  const { origin, availability } = candidate;

  if (origin.kind === "unknown") {
    return "Location unknown";
  }

  if (origin.kind === "current_load_end") {
    const finishing = `finishing ${availability.delivery?.loadNumber ?? "their load"}${place ? ` in ${place}` : ""}`;

    return candidate.availableAt
      ? `${finishing}, ${approximateTimeLabel(candidate.availableAt, timeZone, now)}`
      : finishing;
  }

  const kind = origin.kind === "last_drop" ? "last drop" : "home base";

  return place ? `${kind}, ${place}` : kind;
}

const FEASIBILITY_LABELS: Record<CandidateFeasibility, string | null> = {
  makes_it: "Makes it",
  tight: "Tight",
  late: "Late",
  unknown: null,
};

/** The chip against the pickup window; null when there is nothing to judge. */
export function feasibilityLabel(feasibility: CandidateFeasibility) {
  return FEASIBILITY_LABELS[feasibility];
}

/** "190 mi from the pickup" or "at the pickup"; null when the driver's origin is unknown. */
function fromPickupLabel(candidate: RosterDriverCandidate) {
  if (candidate.distanceMeters === null) {
    return null;
  }

  return isAtPickup(candidate)
    ? "at the pickup"
    : `${formatMiles(candidate.distanceMeters)} from the pickup`;
}

/** "about 5h drive"; a measured route drops the "about". */
function aboutDriveLabel(candidate: RosterDriverCandidate) {
  if (candidate.driveSeconds === null || isAtPickup(candidate)) {
    return null;
  }

  const drive = `${formatMinutes(candidate.driveSeconds / 60)} drive`;

  return candidate.driveSource === "routed" ? drive : `about ${drive}`;
}

/**
 * One driver in a sentence, for whoever picks who takes the load: "Free now
 * · 190 mi from the pickup · about 5h drive", or "On CRF-10614, free about
 * 3:00 PM CST in San Antonio TX · 190 mi from the pickup". A driver whose
 * whereabouts are unknown says so instead of a distance.
 */
export function candidateSentence(
  candidate: RosterDriverCandidate,
  timeZone: string,
  now: Date
) {
  const { availability, availableAt } = candidate;
  const load = availability.delivery?.loadNumber ?? null;
  let lead = "Free now";

  if (availability.status === "on_load") {
    const place = placeOf(candidate);

    lead = [
      `On ${load ?? "a load"}`,
      availableAt
        ? `, free ${approximateTimeLabel(availableAt, timeZone, now)}`
        : "",
      availableAt && place ? ` in ${place}` : "",
    ].join("");
  } else if (availability.status === "pending_request") {
    lead = load ? `Asked to take ${load}` : "Asked to take another load";
  }

  return [
    lead,
    fromPickupLabel(candidate) ?? "location unknown",
    // The drive is from where they are free, which a busy driver is not yet.
    availability.status === "on_load" ? null : aboutDriveLabel(candidate),
  ]
    .filter(Boolean)
    .join(" · ");
}

const WINDOW_WARNINGS: Record<CandidateFeasibility, string | null> = {
  late: "Would reach the pickup after its window",
  makes_it: null,
  tight: "Cutting it close for the pickup window",
  unknown: null,
};

/** What to know before picking a driver who may miss the pickup; null otherwise. */
export function pickupWindowWarning(feasibility: CandidateFeasibility) {
  return WINDOW_WARNINGS[feasibility];
}
