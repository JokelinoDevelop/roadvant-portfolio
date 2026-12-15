import { offsetByHours } from "@/common/utils/date";

import { driveHours } from "./builders/routes";
import { DELIVERED_LOADS, LIVE_LOADS, OPEN_LOADS } from "./busy-day-loads";
import type {
  BusyDayTiming,
  DeliveredLoad,
  LiveLoad,
  OpenLoad,
} from "./busy-day-loads";
import { facilityAt } from "./facilities";
import { FLEET_DRIVERS } from "./fleet-drivers";
import type { FleetDriverKey } from "./fleet-drivers";
import type { SeedRequest, SeedScenario, SeedStop } from "./scenarios";
import type { SessionSpec } from "./tracking-scenarios";
import { routeZoneOnLeg, routeZonePosition } from "./zones";

/*
 * The primary organization's busy day, laid out around the seed moment: every
 * time below is in hours from `now`. Drive times follow the fixture road
 * distance at highway pace, so a truck's taps, its trail, its ETA and its
 * windows agree with each other on every lane.
 */

type Position = { latitude: number; longitude: number };
type HourKeyframe = Position & { hours: number };

/** An hour at each dock. */
const DOCK_HOURS = 1;
/** Legs with at least this much driving take a break at the lane's rest stop. */
const BREAK_AFTER_DRIVE_HOURS = 5;
const BREAK_HOURS = 0.5;
/** Trucks arrive half an hour into their two-hour window when on time. */
const INTO_WINDOW_HOURS = 0.5;
/** The window of an at-risk stop closes this long before the truck gets there. */
const AT_RISK_SHORTFALL_HOURS = 0.75;
const WINDOW_HOURS = 2;
/** Tracking starts half an hour out from the first pickup, about 30 km away. */
const APPROACH_HOURS = 0.5;
const APPROACH_OFFSET_DEGREES = 0.2;
/** A driver starts tracking the next load a quarter hour after completing one. */
const TURNAROUND_HOURS = 0.25;
const QUARTER_HOUR_MS = 15 * 60_000;

type Leg = {
  from: Position;
  to: Position;
  driveHours: number;
  rest?: { position: Position; afterHours: number };
};

function positionOf(facilityIndex: number): Position {
  const { latitude, longitude } = facilityAt(facilityIndex);

  return { latitude, longitude };
}

export function legBetween(fromFacility: number, toFacility: number): Leg {
  const from = positionOf(fromFacility);
  const to = positionOf(toFacility);
  const hours = driveHours(from, to);

  const zone =
    hours >= BREAK_AFTER_DRIVE_HOURS
      ? routeZoneOnLeg(fromFacility, toFacility)
      : undefined;

  return {
    from,
    to,
    driveHours: hours,
    rest: zone && {
      position: routeZonePosition(zone),
      afterHours: hours * zone.fraction,
    },
  };
}

export function legDuration(leg: Leg) {
  return leg.driveHours + (leg.rest ? BREAK_HOURS : 0);
}

/** The wait at the rest stop on a leg left at `departedHours`. */
function restKeyframes(leg: Leg, departedHours: number): HourKeyframe[] {
  if (!leg.rest) {
    return [];
  }

  const pulledIn = departedHours + leg.rest.afterHours;

  return [
    { hours: pulledIn, ...leg.rest.position },
    { hours: pulledIn + BREAK_HOURS, ...leg.rest.position },
  ];
}

/** Hours from `now` to the quarter hour nearest `hours` from now, as a dispatcher books. */
export function onQuarterHour(now: Date, hours: number) {
  const at = offsetByHours(now, hours).getTime();
  const rounded = Math.round(at / QUARTER_HOUR_MS) * QUARTER_HOUR_MS;

  return (rounded - now.getTime()) / 3_600_000;
}

/** Where the next stop's window opens against the truck's ETA. */
function nextWindowStart(etaHours: number, timing: BusyDayTiming) {
  if (timing === "on_time") {
    return etaHours - INTO_WINDOW_HOURS;
  }

  if (timing === "at_risk") {
    const closes = Math.max(0.5, etaHours - AT_RISK_SHORTFALL_HOURS);

    return closes - WINDOW_HOURS;
  }

  return -timing.lateHours - WINDOW_HOURS;
}

/** Stop times walked back from the last stop the truck reached. */
type StopTimes = {
  arrived: (number | undefined)[];
  departed: (number | undefined)[];
};

function walkBack(legs: Leg[], times: StopTimes, lastReached: number) {
  for (let stop = lastReached; stop >= 0; stop -= 1) {
    const departed = times.departed[stop];

    if (times.arrived[stop] === undefined && departed !== undefined) {
      times.arrived[stop] = departed - DOCK_HOURS;
    }

    const arrived = times.arrived[stop];
    const leg = legs[stop - 1];

    if (leg && arrived !== undefined) {
      times.departed[stop - 1] = arrived - legDuration(leg);
    }
  }
}

function deliveredLoad(loadNumber: string): DeliveredLoad {
  const delivered = DELIVERED_LOADS.find(
    (candidate) => candidate.loadNumber === loadNumber
  );

  if (!delivered) {
    throw new Error(`Unknown delivered busy-day load ${loadNumber}`);
  }

  return delivered;
}

function lastOf(route: number[]) {
  const last = route.at(-1);

  if (last === undefined) {
    throw new Error("A busy-day route needs stops");
  }

  return last;
}

/** Where a live truck is: the stop times so far and the stop it heads for next. */
function liveProgress(load: LiveLoad, legs: Leg[]) {
  const times: StopTimes = { arrived: [], departed: [] };
  const { phase } = load;

  switch (phase.kind) {
    case "driving":
    case "resting": {
      const leg = legs[phase.toStop - 1];

      if (!leg) {
        throw new Error(`${load.loadNumber} drives to a stop with no leg`);
      }

      const departed =
        phase.kind === "driving"
          ? phase.hoursOut - legDuration(leg)
          : -phase.minutesAgo / 60 - (leg.rest?.afterHours ?? Number.NaN);

      if (!(departed < 0)) {
        throw new Error(
          `${load.loadNumber} cannot have left its last stop yet`
        );
      }

      times.departed[phase.toStop - 1] = departed;
      walkBack(legs, times, phase.toStop - 1);

      return {
        times,
        next: { stop: phase.toStop, etaHours: departed + legDuration(leg) },
      };
    }

    case "on_site": {
      times.arrived[phase.atStop] = -phase.minutesAgo / 60;
      walkBack(legs, times, phase.atStop);

      return { times, next: undefined };
    }

    case "deadhead": {
      const delivered = deliveredLoad(phase.after);
      const [pickup] = load.route;

      if (pickup === undefined) {
        throw new Error(`${load.loadNumber} has no pickup`);
      }

      const startHours = delivered.completedHours + TURNAROUND_HOURS;

      const deadhead = {
        from: positionOf(lastOf(delivered.route)),
        to: positionOf(pickup),
      };

      return {
        times,
        next: {
          stop: 0,
          etaHours: startHours + driveHours(deadhead.from, deadhead.to),
        },
        deadhead: { startHours, from: deadhead.from },
      };
    }

    default: {
      throw new Error("Unknown busy-day phase");
    }
  }
}

/**
 * Window openings for every stop: the ones reached opened half an hour
 * before arrival, the next one sits against the ETA as the load's timing
 * says, and later ones follow on at highway pace with an hour at each dock.
 */
function windowStarts(
  load: LiveLoad,
  legs: Leg[],
  times: StopTimes,
  next: { stop: number; etaHours: number } | undefined
) {
  const planned: number[] = [];

  return load.route.map((_, stop) => {
    const arrived = times.arrived[stop];

    if (arrived !== undefined) {
      // Leaves an on-site stop after its hour at the dock, or soon if that has passed.
      planned[stop] = Math.max(arrived + DOCK_HOURS, TURNAROUND_HOURS);

      return arrived - INTO_WINDOW_HOURS;
    }

    if (next?.stop === stop) {
      planned[stop] = next.etaHours + DOCK_HOURS;

      return nextWindowStart(next.etaHours, load.timing ?? "on_time");
    }

    const leg = legs[stop - 1];
    const leaves = planned[stop - 1];

    if (!leg || leaves === undefined) {
      throw new Error(`${load.loadNumber} has a stop with no way to reach it`);
    }

    const arrives = leaves + legDuration(leg);
    planned[stop] = arrives + DOCK_HOURS;

    return arrives - INTO_WINDOW_HOURS;
  });
}

function seedStops(
  now: Date,
  route: number[],
  pickups: number,
  windows: number[],
  times: StopTimes
): SeedStop[] {
  return route.map((facility, stop) => ({
    type: stop < pickups ? "pickup" : "dropoff",
    location: facility,
    appointmentHours: onQuarterHour(now, windows[stop] ?? 0),
    arrivedHours: times.arrived[stop],
    departedHours: times.departed[stop],
  }));
}

/** The trail so far: approach, each stop's wait, rest breaks, and the stop ahead. */
function liveKeyframes(
  load: LiveLoad,
  legs: Leg[],
  progress: ReturnType<typeof liveProgress>
): HourKeyframe[] {
  const { times, next } = progress;
  const first = positionOf(load.route[0] ?? 0);

  if ("deadhead" in progress && progress.deadhead && next) {
    return [
      { hours: progress.deadhead.startHours, ...progress.deadhead.from },
      { hours: next.etaHours, ...first },
    ];
  }

  const [firstArrival] = times.arrived;

  if (firstArrival === undefined) {
    throw new Error(`${load.loadNumber} never reached its first stop`);
  }

  const frames: HourKeyframe[] = [
    {
      hours: firstArrival - APPROACH_HOURS,
      latitude: first.latitude - APPROACH_OFFSET_DEGREES,
      longitude: first.longitude - APPROACH_OFFSET_DEGREES,
    },
  ];

  for (const [stop, facility] of load.route.entries()) {
    const position = positionOf(facility);
    const arrived = times.arrived[stop];
    const departed = times.departed[stop];

    if (arrived === undefined) {
      frames.push({ hours: next?.etaHours ?? 0, ...position });
      break;
    }

    frames.push({ hours: arrived, ...position });

    if (departed === undefined) {
      // Still at the dock past the last fix.
      frames.push({ hours: arrived + 3 * DOCK_HOURS, ...position });
      break;
    }

    frames.push({ hours: departed, ...position });
    const leg = legs[stop];

    if (leg) {
      frames.push(...restKeyframes(leg, departed));
    }
  }

  return frames;
}

/** The latest tap at or before now, or an hour ago without one. */
function lastTapHours(times: StopTimes) {
  const taps = [...times.arrived, ...times.departed].filter(
    (hours): hours is number => hours !== undefined && hours <= 0
  );

  return taps.length === 0 ? -1 : Math.max(...taps);
}

export function acceptedRequest(
  driver: FleetDriverKey,
  beforeHours: number
): SeedRequest {
  const createdHours = Math.floor(beforeHours) - 4;

  return {
    email: "fleet",
    fleetDriver: driver,
    state: "accepted",
    createdHours,
    sentHours: createdHours,
    seenHours: createdHours + 0.5,
    acceptedHours: createdHours + 1,
    dispatch: {
      status: "sent",
      attemptCount: 1,
      createdHours,
      lastAttemptHours: createdHours + 0.1,
    },
  };
}

/** Own drivers run the organization's trucks; a carrier's drivers run its loads. */
export function ownDriver(driver: FleetDriverKey) {
  return FLEET_DRIVERS[driver].employer.kind === "own" ? driver : undefined;
}

type LivePlan = {
  scenario: SeedScenario;
  session: SessionSpec;
  keyframes: HourKeyframe[];
};

function livePlan(load: LiveLoad, index: number, now: Date): LivePlan {
  const legs = load.route
    .slice(1)
    .map((to, stop) => legBetween(load.route[stop] ?? to, to));

  const progress = liveProgress(load, legs);
  const windows = windowStarts(load, legs, progress.times, progress.next);
  const keyframes = liveKeyframes(load, legs, progress);
  const startHours = keyframes[0]?.hours ?? -1;

  return {
    keyframes,
    scenario: {
      tenant: "primary",
      loadNumber: load.loadNumber,
      status: "active",
      updatedHours: lastTapHours(progress.times),
      stops: seedStops(
        now,
        load.route,
        load.pickups ?? 1,
        windows,
        progress.times
      ),
      request: acceptedRequest(load.driver, startHours),
      rosterDriver: ownDriver(load.driver),
    },
    session: {
      tenant: "primary",
      loadNumber: load.loadNumber,
      window: {
        kind: "explicit",
        startHours,
        // Phones report every few minutes; the latest fixes vary a little.
        lastFixMinutesAgo: 1 + (index % 3),
      },
      intervalMinutes: startHours < -8 ? 10 : 5,
      keyframes: () =>
        keyframes.map(({ hours, latitude, longitude }) => ({
          at: offsetByHours(now, hours),
          latitude,
          longitude,
        })),
      withRemainingRoute: progress.next !== undefined,
    },
  };
}

function deliveredScenario(load: DeliveredLoad, now: Date): SeedScenario {
  const legs = load.route
    .slice(1)
    .map((to, stop) => legBetween(load.route[stop] ?? to, to));

  const times: StopTimes = { arrived: [], departed: [] };
  const last = load.route.length - 1;
  times.departed[last] = load.completedHours - TURNAROUND_HOURS;
  walkBack(legs, times, last);

  const windows = load.route.map(
    (_, stop) => (times.arrived[stop] ?? 0) - INTO_WINDOW_HOURS
  );

  return {
    tenant: "primary",
    loadNumber: load.loadNumber,
    status: "completed",
    completedHours: load.completedHours,
    updatedHours: load.completedHours,
    stops: seedStops(now, load.route, 1, windows, times),
    request: acceptedRequest(load.driver, times.arrived[0] ?? -12),
    rosterDriver: ownDriver(load.driver),
  };
}

function openScenario(load: OpenLoad, now: Date): SeedScenario {
  const windows = [load.pickupHours];

  for (const [stop, to] of load.route.slice(1).entries()) {
    const leg = legBetween(load.route[stop] ?? to, to);
    windows.push((windows[stop] ?? 0) + DOCK_HOURS + legDuration(leg));
  }

  const times: StopTimes = { arrived: [], departed: [] };
  const { offer } = load;

  return {
    tenant: "primary",
    loadNumber: load.loadNumber,
    status: "awaiting_driver",
    updatedHours: -1,
    stops: seedStops(now, load.route, 1, windows, times),
    ...(offer && {
      request: {
        email: "fleet",
        fleetDriver: offer.driver,
        state: "pending",
        createdHours: -1.5,
        sentHours: -1.5,
        expiresHours: offer.expiresHours,
        seenHours: offer.seen ? -0.5 : undefined,
        dispatch: {
          status: "sent",
          attemptCount: 1,
          createdHours: -1.5,
          lastAttemptHours: -1.4,
        },
      },
      rosterDriver: ownDriver(offer.driver),
    }),
  };
}

/** The busy day's loads: live trucks, loads delivered today, and loads waiting for a driver. */
export function busyDayScenarios(now: Date): SeedScenario[] {
  return [
    ...LIVE_LOADS.map((load, index) => livePlan(load, index, now).scenario),
    ...DELIVERED_LOADS.map((load) => deliveredScenario(load, now)),
    ...OPEN_LOADS.map((load) => openScenario(load, now)),
  ];
}

/** Tracking for the busy day: each live truck's open session and each delivered load's trip. */
export function busyDaySessionSpecs(now: Date): SessionSpec[] {
  return [
    ...LIVE_LOADS.map((load, index) => livePlan(load, index, now).session),
    ...DELIVERED_LOADS.map(
      (load): SessionSpec => ({
        tenant: "primary",
        loadNumber: load.loadNumber,
        window: { kind: "trip" },
        endReason: "completed",
        intervalMinutes: 10,
      })
    ),
  ];
}
