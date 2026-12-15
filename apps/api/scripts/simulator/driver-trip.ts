import { CHATTY_MESSAGES, PLANNED_MPH, cruiseMph } from "./behaviours";
import type { Behaviour } from "./behaviours";
import {
  approachStart,
  gpsFix,
  legMinutes,
  milesPerHourToMetersPerMinute,
  minuteOfDriving,
  positionAlongLane,
  roadMeters,
} from "./lane-path";
import type { Position } from "./lane-path";
import type { Random } from "./random";

export type SimStop = {
  id: string;
  type: "pickup" | "dropoff";
  /** Null for a stop the geocoder never placed: the truck drives there blind. */
  position: Position | null;
  /** Minutes from the start of the simulation; null without an appointment. */
  appointmentMinute: number | null;
  /** When the appointment window closes, in the same minutes; null without one. */
  windowEndMinute: number | null;
  arrived: boolean;
  departed: boolean;
  label: string;
};

/** An accepted load as the driver's phone sees it. */
export type SimLoad = {
  requestId: string;
  loadNumber: string;
  /** In plan order. */
  stops: SimStop[];
  /** Tracking has started at least once, so arrivals can be tapped. */
  started: boolean;
};

type DrivingLeg = {
  kind: "driving";
  stopIndex: number;
  /** Null when neither the truck's position nor the stop's is known. */
  from: Position | null;
  legMeters: number;
  coveredMeters: number;
  /** -1 to 1: which way and how far the road bows. */
  bend: number;
  /** Where the phone stops reporting on this leg, and for how long. */
  quiet: { atMeters: number; minutes: number } | null;
  /** Where a chatty driver messages dispatch on this leg. */
  messageAtMeters: number | null;
};

export type TripPhase =
  | { kind: "waiting"; departMinute: number }
  | DrivingLeg
  | { kind: "reached"; stopIndex: number; tapMinute: number }
  | { kind: "dwelling"; stopIndex: number; departMinute: number }
  | { kind: "finishing" }
  | { kind: "done" };

export type DriverTrip = {
  load: SimLoad;
  behaviour: Behaviour;
  phase: TripPhase;
  /** Null until the truck's position is known. */
  position: Position | null;
  /** While set, fixes are recorded but held on the phone until this minute. */
  silentUntil: number | null;
  quietUsed: boolean;
  messageSent: boolean;
};

/** What the driver's phone does in a minute, in order. */
export type TripEffect =
  | { kind: "start_tracking" }
  | { kind: "position"; position: Position; deliver: boolean }
  | { kind: "arrive"; stop: SimStop }
  | { kind: "depart"; stop: SimStop }
  | { kind: "message"; body: string }
  | { kind: "proof"; stop: SimStop }
  | { kind: "complete" }
  | { kind: "note"; text: string };

/** A minute's outcome: the trip after it and what the phone did. */
export type TripStep = { trip: DriverTrip; effects: TripEffect[] };

/** Dwell at a stop between the arrival and departure taps, in minutes. */
const DWELL_MINUTES = { min: 30, max: 90 } as const;
/** How long a forgetful driver waits at a stop before tapping arrival. */
const FORGOTTEN_ARRIVAL_MINUTES = { min: 20, max: 60 } as const;
/** How long a quiet phone stops reporting. */
const QUIET_MINUTES = { min: 30, max: 60 } as const;
/** A leg must be at least this long for a phone to go quiet on it. */
const QUIET_LEG_MINUTES = 60;
/** How far back from the pickup a truck with no known position starts. */
const APPROACH_METERS = { min: 40_000, max: 120_000 } as const;
/** A stop the geocoder never placed counts as this far away. */
const BLIND_LEG_METERS = 100_000;

/**
 * The minute a driver sets off for the first pickup: soon, or early enough to
 * reach a later pickup appointment at the planned speed with some slack. A
 * slow driver plans the same way, so they arrive late.
 */
export function plannedDepartureMinute(
  load: SimLoad,
  start: Position,
  minute: number,
  random: Random
): number {
  const soon = minute + random.int(2, 15);
  const [pickup] = load.stops;

  if (pickup?.appointmentMinute === null || !pickup?.position) {
    return soon;
  }

  const driveMinutes = legMinutes(start, pickup.position, PLANNED_MPH);
  const slack = random.int(15, 45);

  return Math.max(
    soon,
    Math.round(pickup.appointmentMinute - driveMinutes - slack)
  );
}

/** Where a truck with no known position begins the drive to the first stop. */
export function startingPosition(load: SimLoad, random: Random): Position {
  const [first, second] = load.stops;

  if (!first?.position) {
    throw new Error(`${load.loadNumber} has no located first stop`);
  }

  return approachStart(
    first.position,
    second?.position ?? null,
    random.between(APPROACH_METERS.min, APPROACH_METERS.max)
  );
}

/**
 * Picks the trip up from the load's state on the server: an untracked load
 * waits to set off, a stop that was arrived at but not left is a dwell, and
 * otherwise the truck drives on from where it last reported.
 */
export function resumeTrip(
  load: SimLoad,
  behaviour: Behaviour,
  lastPosition: Position | null,
  minute: number,
  random: Random
): DriverTrip {
  const trip: DriverTrip = {
    load,
    behaviour,
    phase: { kind: "done" },
    position: lastPosition,
    silentUntil: null,
    quietUsed: false,
    messageSent: false,
  };

  const nextIndex = load.stops.findIndex((stop) => !stop.departed);
  const nextStop = load.stops[nextIndex];

  if (!nextStop) {
    return { ...trip, phase: { kind: "finishing" } };
  }

  const position =
    lastPosition ??
    (nextIndex > 0
      ? load.stops[nextIndex - 1]?.position
      : startingPosition(load, random)) ??
    null;

  if (!load.started) {
    const start = position ?? startingPosition(load, random);

    return {
      ...trip,
      position: start,
      phase: {
        kind: "waiting",
        departMinute: plannedDepartureMinute(load, start, minute, random),
      },
    };
  }

  if (nextStop.arrived) {
    return {
      ...trip,
      position: nextStop.position ?? position,
      phase: {
        kind: "dwelling",
        stopIndex: nextIndex,
        departMinute: minute + random.int(10, 60),
      },
    };
  }

  const resumed = { ...trip, position };

  return { ...resumed, phase: startLeg(resumed, nextIndex, random) };
}

function startLeg(
  trip: DriverTrip,
  stopIndex: number,
  random: Random
): DrivingLeg {
  const target = trip.load.stops[stopIndex]?.position ?? null;
  const from = trip.position ?? target;

  const legMeters =
    from && target ? Math.max(1, roadMeters(from, target)) : BLIND_LEG_METERS;

  const expectedMinutes =
    legMeters / milesPerHourToMetersPerMinute(cruiseMph(trip.behaviour));

  const quietHere =
    trip.behaviour === "quiet" &&
    !trip.quietUsed &&
    expectedMinutes >= QUIET_LEG_MINUTES;

  const loadedLeg = trip.load.stops[stopIndex]?.type === "dropoff";

  const chatHere =
    trip.behaviour === "chatty" && !trip.messageSent && loadedLeg;

  return {
    kind: "driving",
    stopIndex,
    from,
    legMeters,
    coveredMeters: 0,
    bend: random.between(-1, 1),
    quiet: quietHere
      ? {
          atMeters: legMeters * random.between(0.2, 0.6),
          minutes: random.int(QUIET_MINUTES.min, QUIET_MINUTES.max),
        }
      : null,
    messageAtMeters: chatHere ? legMeters * random.between(0.3, 0.7) : null,
  };
}

function positionEffect(
  trip: DriverTrip,
  minute: number,
  random: Random
): TripEffect[] {
  if (!trip.position) {
    return [];
  }

  const deliver = trip.silentUntil === null || minute >= trip.silentUntil;

  return [
    { kind: "position", position: gpsFix(trip.position, random), deliver },
  ];
}

function stopAt(trip: DriverTrip, index: number): SimStop {
  const stop = trip.load.stops[index];

  if (!stop) {
    throw new Error(`${trip.load.loadNumber} has no stop ${index + 1}`);
  }

  return stop;
}

function drive(
  trip: DriverTrip,
  leg: DrivingLeg,
  minute: number,
  random: Random
): TripStep {
  const effects: TripEffect[] = [];
  const stop = stopAt(trip, leg.stopIndex);

  const coveredMeters =
    leg.coveredMeters + minuteOfDriving(cruiseMph(trip.behaviour), random);

  let next: DriverTrip = trip;

  if (leg.quiet && coveredMeters >= leg.quiet.atMeters && !trip.quietUsed) {
    next = {
      ...next,
      quietUsed: true,
      silentUntil: minute + leg.quiet.minutes,
    };

    effects.push({
      kind: "note",
      text: `phone stops reporting for ${leg.quiet.minutes} min`,
    });
  }

  if (
    leg.messageAtMeters !== null &&
    coveredMeters >= leg.messageAtMeters &&
    !trip.messageSent
  ) {
    next = { ...next, messageSent: true };
    effects.push({ kind: "message", body: random.pick(CHATTY_MESSAGES) });
  }

  const progress = coveredMeters / leg.legMeters;

  const position =
    stop.position && leg.from
      ? positionAlongLane(leg.from, stop.position, progress, leg.bend)
      : null;

  if (progress < 1) {
    next = {
      ...next,
      position: position ?? next.position,
      phase: { ...leg, coveredMeters },
    };

    return {
      trip: next,
      effects: [
        ...effects,
        ...(position ? positionEffect(next, minute, random) : []),
      ],
    };
  }

  const tapDelay =
    trip.behaviour === "forgetful"
      ? random.int(FORGOTTEN_ARRIVAL_MINUTES.min, FORGOTTEN_ARRIVAL_MINUTES.max)
      : random.int(0, 2);

  next = {
    ...next,
    position: stop.position ?? next.position,
    phase: {
      kind: "reached",
      stopIndex: leg.stopIndex,
      tapMinute: minute + tapDelay,
    },
  };

  effects.push({ kind: "note", text: `reaches ${stop.type} ${stop.label}` });

  return {
    trip: next,
    effects: [...effects, ...positionEffect(next, minute, random)],
  };
}

function leaveStop(
  trip: DriverTrip,
  stopIndex: number,
  random: Random
): TripStep {
  const stop = stopAt(trip, stopIndex);
  const effects: TripEffect[] = [{ kind: "depart", stop }];
  const departed = markStop(trip, stopIndex, { departed: true });

  if (stopIndex + 1 >= trip.load.stops.length) {
    return { trip: { ...departed, phase: { kind: "finishing" } }, effects };
  }

  return {
    trip: { ...departed, phase: startLeg(departed, stopIndex + 1, random) },
    effects,
  };
}

function markStop(
  trip: DriverTrip,
  stopIndex: number,
  change: Partial<Pick<SimStop, "arrived" | "departed">>
): DriverTrip {
  return {
    ...trip,
    load: {
      ...trip.load,
      stops: trip.load.stops.map((stop, index) =>
        index === stopIndex ? { ...stop, ...change } : stop
      ),
    },
  };
}

/**
 * One simulated minute of a driver's trip: what changed and what the phone
 * does about it. Pure, so a given seed always plays the same trip.
 */
export function stepTrip(
  trip: DriverTrip,
  minute: number,
  random: Random
): TripStep {
  let current = trip;
  const effects: TripEffect[] = [];

  if (current.silentUntil !== null && minute >= current.silentUntil) {
    current = { ...current, silentUntil: null };
    effects.push({ kind: "note", text: "phone reports again" });
  }

  const { phase } = current;
  let step: TripStep;

  switch (phase.kind) {
    case "waiting": {
      if (minute < phase.departMinute) {
        return { trip: current, effects };
      }

      const started: DriverTrip = {
        ...current,
        load: { ...current.load, started: true },
      };

      step = {
        trip: { ...started, phase: startLeg(started, 0, random) },
        effects: [{ kind: "start_tracking" }],
      };

      step.effects.push(...positionEffect(step.trip, minute, random));
      break;
    }

    case "driving": {
      step = drive(current, phase, minute, random);
      break;
    }

    case "reached": {
      step = {
        trip: current,
        effects: positionEffect(current, minute, random),
      };

      if (minute >= phase.tapMinute) {
        step.trip = {
          ...markStop(current, phase.stopIndex, { arrived: true }),
          phase: {
            kind: "dwelling",
            stopIndex: phase.stopIndex,
            departMinute:
              minute + random.int(DWELL_MINUTES.min, DWELL_MINUTES.max),
          },
        };

        step.effects.push({
          kind: "arrive",
          stop: stopAt(current, phase.stopIndex),
        });
      }

      break;
    }

    case "dwelling": {
      step = {
        trip: current,
        effects: positionEffect(current, minute, random),
      };

      if (minute >= phase.departMinute) {
        const left = leaveStop(current, phase.stopIndex, random);
        step = { trip: left.trip, effects: [...step.effects, ...left.effects] };
      }

      break;
    }

    case "finishing": {
      const lastStop = current.load.stops.at(-1);

      step = {
        trip: { ...current, phase: { kind: "done" } },
        effects: [
          ...(lastStop ? [{ kind: "proof" as const, stop: lastStop }] : []),
          { kind: "complete" },
        ],
      };

      break;
    }

    case "done": {
      return { trip: current, effects };
    }

    default: {
      return phase satisfies never;
    }
  }

  return { trip: step.trip, effects: [...effects, ...step.effects] };
}
