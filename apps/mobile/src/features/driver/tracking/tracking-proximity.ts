/**
 * Where this phone asks the OS to watch for the truck, and what it does when
 * the truck gets there. The server decides arrivals from the uploaded points;
 * these regions only make the phone sample more precisely near a stop and
 * offer to start sharing near the first pickup. Pure functions, no native calls.
 */

/** Around each remaining stop of the delivery being recorded. */
export const NEAR_STOP_RADIUS_METERS = 2000;

/** Around the first pickup of a load that has not started sharing yet. */
export const PICKUP_PROMPT_RADIUS_METERS = 5000;

/** iOS monitors at most 20 regions per app (Android allows 100). */
export const MAX_REGIONS = 20;

/** Precise sampling ends this long after a departure at the latest. */
export const PRECISE_LINGER_MS = 30 * 60_000;

export type Coordinates = { latitude: number; longitude: number };

export type ProximityRegion = Coordinates & {
  identifier: string;
  radius: number;
  notifyOnEnter: boolean;
  notifyOnExit: boolean;
};

type RegionStop = {
  id: string;
  coordinates: Coordinates | null;
  departedAt: string | null;
};

/** The delivery this phone is recording, with its stops in plan order. */
export type RecordingDelivery = { requestId: string; stops: RegionStop[] };

/** An accepted load whose driver has not started sharing yet. */
export type UpcomingPickup = {
  requestId: string;
  coordinates: Coordinates | null;
  appointmentStart: string | null;
  timeZone: string;
};

export type RegionEvent = { kind: "enter" | "exit"; identifier: string };

/**
 * What the phone remembers between region events: the stops it is near and,
 * after a departure nearby, until when precise sampling may continue.
 */
export type ProximityState = {
  nearStopIds: string[];
  lingerUntil: number | null;
};

export type SamplingProfile = "normal" | "precise";

export type PickupArrivalAction = "none" | "prompt" | "start";

export const EMPTY_PROXIMITY: ProximityState = {
  nearStopIds: [],
  lingerUntil: null,
};

const NEAR_PREFIX = "near:";
const PICKUP_PREFIX = "pickup:";

export type RegionTarget =
  | { kind: "near_stop"; stopId: string }
  | { kind: "pickup"; requestId: string };

export function parseRegionIdentifier(identifier: string): RegionTarget | null {
  if (identifier.startsWith(NEAR_PREFIX)) {
    return { kind: "near_stop", stopId: identifier.slice(NEAR_PREFIX.length) };
  }

  if (identifier.startsWith(PICKUP_PREFIX)) {
    return {
      kind: "pickup",
      requestId: identifier.slice(PICKUP_PREFIX.length),
    };
  }

  return null;
}

function dayInZone(at: number, timeZone: string) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(at));
  } catch {
    return null;
  }
}

/** The pickup's appointment falls on today's date where the pickup is. */
export function isPickupToday(
  pickup: Pick<UpcomingPickup, "appointmentStart" | "timeZone">,
  now: number
) {
  if (!pickup.appointmentStart) {
    return false;
  }

  const day = dayInZone(Date.parse(pickup.appointmentStart), pickup.timeZone);

  return day !== null && day === dayInZone(now, pickup.timeZone);
}

/**
 * The regions to watch. While recording: the delivery's stops not yet
 * departed, in plan order. Otherwise: today's first pickups of loads that
 * have not started sharing. Never more than the OS allows.
 */
export function proximityRegions(input: {
  recording: RecordingDelivery | null;
  upcoming: UpcomingPickup[];
  now: number;
}): ProximityRegion[] {
  if (input.recording) {
    return input.recording.stops
      .flatMap((stop) =>
        stop.coordinates && !stop.departedAt
          ? [
              {
                ...stop.coordinates,
                identifier: `${NEAR_PREFIX}${stop.id}`,
                radius: NEAR_STOP_RADIUS_METERS,
                notifyOnEnter: true,
                notifyOnExit: true,
              },
            ]
          : []
      )
      .slice(0, MAX_REGIONS);
  }

  return input.upcoming
    .flatMap((pickup) =>
      pickup.coordinates && isPickupToday(pickup, input.now)
        ? [
            {
              ...pickup.coordinates,
              identifier: `${PICKUP_PREFIX}${pickup.requestId}`,
              radius: PICKUP_PROMPT_RADIUS_METERS,
              notifyOnEnter: true,
              notifyOnExit: false,
            },
          ]
        : []
    )
    .slice(0, MAX_REGIONS);
}

/** Records entering or leaving a stop's near region. */
export function applyRegionEvent(
  state: ProximityState,
  event: RegionEvent
): ProximityState {
  const target = parseRegionIdentifier(event.identifier);

  if (target?.kind !== "near_stop") {
    return state;
  }

  const others = state.nearStopIds.filter((id) => id !== target.stopId);

  return {
    ...state,
    nearStopIds: event.kind === "enter" ? [...others, target.stopId] : others,
  };
}

/**
 * After the regions changed (a stop was departed, or recording stopped):
 * forgets stops no longer watched. Leaving a stop's region by departing it,
 * rather than by driving out, keeps precise sampling for a while.
 */
export function pruneToRegions(
  state: ProximityState,
  regions: ProximityRegion[],
  now: number
): ProximityState {
  const watched = new Set(
    regions.flatMap((region) => {
      const target = parseRegionIdentifier(region.identifier);

      return target?.kind === "near_stop" ? [target.stopId] : [];
    })
  );

  const nearStopIds = state.nearStopIds.filter((id) => watched.has(id));
  const departedNearby = nearStopIds.length < state.nearStopIds.length;

  return {
    nearStopIds,
    lingerUntil: departedNearby ? now + PRECISE_LINGER_MS : state.lingerUntil,
  };
}

export function samplingProfileFor(
  state: ProximityState,
  now: number
): SamplingProfile {
  const lingering = state.lingerUntil !== null && now < state.lingerUntil;

  return state.nearStopIds.length > 0 || lingering ? "precise" : "normal";
}

/** Near the first pickup: nothing while sharing, else ask or (opted in) start. */
export function pickupArrivalAction(input: {
  recording: boolean;
  autoStart: boolean;
}): PickupArrivalAction {
  if (input.recording) {
    return "none";
  }

  return input.autoStart ? "start" : "prompt";
}
