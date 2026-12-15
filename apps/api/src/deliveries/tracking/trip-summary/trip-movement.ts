import { haversineMeters } from "@roadvant/shared/geo-distance";

/** Samples reporting a worse accuracy than this are too vague to measure with. */
export const MAX_ACCURACY_METERS = 100;

/** Faster than any truck: a leg implying more is a GPS error, not movement. */
export const MAX_PLAUSIBLE_SPEED_MPS = 200 / 3.6;

/** A truck staying within this distance of where it halted is stopped. */
export const STOP_RADIUS_METERS = 150;

/** Shorter halts (traffic, lights) count as driving. */
export const MIN_STOP_MS = 5 * 60_000;

/**
 * Phones save about one sample a minute. A longer silence outside a stop is
 * untracked time: the truck moved, but how and when is unknown.
 */
export const MAX_TRACKED_GAP_MS = 10 * 60_000;

export type MovementSample = {
  sessionId: string;
  capturedAt: Date;
  latitude: number;
  longitude: number;
  accuracy: number | null;
};

export type TripMovement = {
  distanceMeters: number;
  drivingMs: number;
  stoppedMs: number;
  untrackedMs: number;
  stopPeriodCount: number;
  usedSampleCount: number;
  discardedSampleCount: number;
  firstCapturedAt: Date | null;
  lastCapturedAt: Date | null;
};

type Leg = { distanceMeters: number; durationMs: number };

function legBetween(from: MovementSample, to: MovementSample): Leg {
  return {
    distanceMeters: haversineMeters(from, to),
    durationMs: to.capturedAt.getTime() - from.capturedAt.getTime(),
  };
}

function isImpossibleLeg(from: MovementSample, to: MovementSample) {
  const { distanceMeters, durationMs } = legBetween(from, to);
  // Equal timestamps still allow a second's worth of movement (jitter).
  const seconds = Math.max(durationMs / 1000, 1);

  return distanceMeters / seconds > MAX_PLAUSIBLE_SPEED_MPS;
}

/**
 * Drops samples that cannot be trusted: poor reported accuracy (unknown
 * accuracy is kept), then isolated spikes whose every adjacent leg implies an
 * impossible speed. Interior spikes go first so a trustworthy endpoint is
 * judged against its real neighbor. A burst of several consecutive bad
 * samples that agree with each other is not detected.
 *
 * `samples` must belong to one session, in capture order.
 */
export function reliableSamples<Sample extends MovementSample>(
  samples: Sample[]
): Sample[] {
  const accurate = samples.filter(
    (sample) =>
      sample.accuracy === null || sample.accuracy <= MAX_ACCURACY_METERS
  );

  const withoutInteriorSpikes = accurate.filter((sample, index) => {
    const previous = accurate[index - 1];
    const next = accurate[index + 1];

    return !(
      previous &&
      next &&
      isImpossibleLeg(previous, sample) &&
      isImpossibleLeg(sample, next)
    );
  });

  return withoutInteriorSpikes.filter((sample, index) => {
    const previous = withoutInteriorSpikes[index - 1];
    const next = withoutInteriorSpikes[index + 1];

    if (!previous && next) {
      return !isImpossibleLeg(sample, next);
    }

    if (previous && !next) {
      return !isImpossibleLeg(previous, sample);
    }

    return true;
  });
}

/**
 * Index ranges `[first, last]` where the truck stayed within
 * {@link STOP_RADIUS_METERS} of the first sample for at least
 * {@link MIN_STOP_MS} (stay-point detection). A silence with no displacement
 * is part of the stop: a parked phone often saves nothing.
 */
export function stopPeriods(samples: MovementSample[]) {
  const periods: [first: number, last: number][] = [];
  let first = 0;

  while (first < samples.length) {
    const last = lastIndexWithinStopRadius(samples, first);

    const stayedMs =
      (samples[last]?.capturedAt.getTime() ?? 0) -
      (samples[first]?.capturedAt.getTime() ?? 0);

    if (stayedMs >= MIN_STOP_MS) {
      periods.push([first, last]);
      first = last + 1;
    } else {
      first += 1;
    }
  }

  return periods;
}

/** The last index, scanning forward, still within the stop radius of `samples[first]`. */
function lastIndexWithinStopRadius(samples: MovementSample[], first: number) {
  const anchor = samples[first];
  let last = first;

  for (let index = first + 1; index < samples.length; index += 1) {
    const sample = samples[index];

    if (
      !(anchor && sample) ||
      haversineMeters(anchor, sample) > STOP_RADIUS_METERS
    ) {
      break;
    }

    last = index;
  }

  return last;
}

function emptyMovement(): TripMovement {
  return {
    distanceMeters: 0,
    drivingMs: 0,
    stoppedMs: 0,
    untrackedMs: 0,
    stopPeriodCount: 0,
    usedSampleCount: 0,
    discardedSampleCount: 0,
    firstCapturedAt: null,
    lastCapturedAt: null,
  };
}

/**
 * Classifies every leg between consecutive reliable samples of one session.
 * Legs inside a stop are stopped time with no distance (GPS jitter is not
 * travel); legs longer than {@link MAX_TRACKED_GAP_MS} are untracked but
 * their straight-line distance counts, a lower bound of the road taken.
 */
function sessionMovement(samples: MovementSample[]): TripMovement {
  const movement = emptyMovement();
  const periods = stopPeriods(samples);
  const stopOf = new Map<number, number>();

  for (const [periodIndex, [first, last]] of periods.entries()) {
    for (let index = first; index <= last; index += 1) {
      stopOf.set(index, periodIndex);
    }
  }

  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1];
    const sample = samples[index];

    if (!(previous && sample)) {
      continue;
    }

    const leg = legBetween(previous, sample);
    const stopIndex = stopOf.get(index);

    const insideStop =
      stopIndex !== undefined && stopIndex === stopOf.get(index - 1);

    if (insideStop) {
      movement.stoppedMs += leg.durationMs;
    } else if (leg.durationMs > MAX_TRACKED_GAP_MS) {
      movement.untrackedMs += leg.durationMs;
      movement.distanceMeters += leg.distanceMeters;
    } else {
      movement.drivingMs += leg.durationMs;
      movement.distanceMeters += leg.distanceMeters;
    }
  }

  movement.stopPeriodCount = periods.length;
  movement.usedSampleCount = samples.length;
  movement.firstCapturedAt = samples[0]?.capturedAt ?? null;
  movement.lastCapturedAt = samples.at(-1)?.capturedAt ?? null;

  return movement;
}

function groupBySession(samples: MovementSample[]) {
  const sessions = new Map<string, MovementSample[]>();

  for (const sample of samples) {
    const session = sessions.get(sample.sessionId) ?? [];
    session.push(sample);
    sessions.set(sample.sessionId, session);
  }

  return [...sessions.values()].map((session) =>
    session.toSorted(
      (left, right) => left.capturedAt.getTime() - right.capturedAt.getTime()
    )
  );
}

function earliest(left: Date | null, right: Date | null) {
  if (!(left && right)) {
    return left ?? right;
  }

  return left <= right ? left : right;
}

function latest(left: Date | null, right: Date | null) {
  if (!(left && right)) {
    return left ?? right;
  }

  return left >= right ? left : right;
}

/**
 * Distance and time split of a delivery's recorded samples. Each session is
 * measured on its own: the time between sessions, when tracking was off, is
 * not part of any total.
 */
export function summarizeTripMovement(samples: MovementSample[]): TripMovement {
  const total = emptyMovement();

  for (const session of groupBySession(samples)) {
    const reliable = reliableSamples(session);
    const movement = sessionMovement(reliable);

    total.distanceMeters += movement.distanceMeters;
    total.drivingMs += movement.drivingMs;
    total.stoppedMs += movement.stoppedMs;
    total.untrackedMs += movement.untrackedMs;
    total.stopPeriodCount += movement.stopPeriodCount;
    total.usedSampleCount += movement.usedSampleCount;
    total.discardedSampleCount += session.length - reliable.length;

    total.firstCapturedAt = earliest(
      total.firstCapturedAt,
      movement.firstCapturedAt
    );

    total.lastCapturedAt = latest(
      total.lastCapturedAt,
      movement.lastCapturedAt
    );
  }

  return total;
}
