import { haversineMeters } from "@roadvant/shared/geo-distance";

import { MAX_CONNECTED_GAP_MS } from "../tracking-paths";
import type { TrackingPoint } from "../tracking-paths";

type Position = [longitude: number, latitude: number];

/** Playback jumps over silences longer than this (offline, or parked without saving). */
export const SKIPPED_SILENCE_MS = 10 * 60_000;

/** A straight move between two consecutive samples of one session. */
export type ReplayLeg = {
  sessionId: string;
  startMs: number;
  endMs: number;
  from: Position;
  to: Position;
  speedMps: number;
};

/**
 * Recorded samples prepared for playback. Legs follow the map's connection
 * rule: consecutive samples of one session at most
 * {@link MAX_CONNECTED_GAP_MS} apart.
 */
export type ReplayTimeline = {
  startMs: number;
  endMs: number;
  /** Capture times in ascending order, parallel to `samplePositions`. */
  sampleTimes: number[];
  samplePositions: Position[];
  /** Legs ordered by start time, parallel to `legStartTimes`. */
  legs: ReplayLeg[];
  legStartTimes: number[];
  /** Every leg's end time, ascending: how many legs a moment has driven. */
  legEndTimes: number[];
};

export type ReplayPosition = {
  position: Position;
  /** Capture time of the latest sample at or before the moment. */
  sampleTimeMs: number;
  /** Speed of the leg being driven; null between legs (no connection). */
  speedMps: number | null;
  /** Legs fully driven by this moment. */
  drivenLegCount: number;
  /** The part of the current leg already driven, for drawing. */
  currentLeg: { sessionId: string; from: Position; to: Position } | null;
};

type TimedPoint = Pick<
  TrackingPoint,
  "sessionId" | "sequence" | "capturedAt" | "longitude" | "latitude"
>;

/** Index of the last value <= `target` in ascending `values`; -1 if none. */
export function lastIndexAtOrBefore(values: number[], target: number) {
  let low = 0;
  let high = values.length - 1;
  let found = -1;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);

    if ((values[middle] ?? Number.POSITIVE_INFINITY) <= target) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }

  return found;
}

function legsOf(ordered: (TimedPoint & { timeMs: number })[]) {
  const previousBySession = new Map<string, TimedPoint & { timeMs: number }>();
  const legs: ReplayLeg[] = [];

  for (const point of ordered) {
    const previous = previousBySession.get(point.sessionId);
    previousBySession.set(point.sessionId, point);

    if (!previous) {
      continue;
    }

    const durationMs = point.timeMs - previous.timeMs;

    if (durationMs <= 0 || durationMs > MAX_CONNECTED_GAP_MS) {
      continue;
    }

    legs.push({
      sessionId: point.sessionId,
      startMs: previous.timeMs,
      endMs: point.timeMs,
      from: [previous.longitude, previous.latitude],
      to: [point.longitude, point.latitude],
      speedMps: haversineMeters(previous, point) / (durationMs / 1000),
    });
  }

  return legs;
}

/** Null without samples: there is nothing to play. */
export function buildReplayTimeline(
  points: TimedPoint[]
): ReplayTimeline | null {
  const ordered = points
    .map((point) => ({ ...point, timeMs: Date.parse(point.capturedAt) }))
    .toSorted(
      (left, right) =>
        left.timeMs - right.timeMs || left.sequence - right.sequence
    );

  const [first] = ordered;
  const last = ordered.at(-1);

  if (!(first && last)) {
    return null;
  }

  const legs = legsOf(ordered).toSorted(
    (left, right) => left.startMs - right.startMs
  );

  return {
    startMs: first.timeMs,
    endMs: last.timeMs,
    sampleTimes: ordered.map((point) => point.timeMs),
    samplePositions: ordered.map((point) => [point.longitude, point.latitude]),
    legs,
    legStartTimes: legs.map((leg) => leg.startMs),
    legEndTimes: legs.map((leg) => leg.endMs).toSorted((a, b) => a - b),
  };
}

function interpolate(from: Position, to: Position, fraction: number): Position {
  return [
    from[0] + (to[0] - from[0]) * fraction,
    from[1] + (to[1] - from[1]) * fraction,
  ];
}

function legAt(timeline: ReplayTimeline, timeMs: number) {
  const leg =
    timeline.legs[lastIndexAtOrBefore(timeline.legStartTimes, timeMs)];

  return leg && timeMs <= leg.endMs ? leg : null;
}

/**
 * Where the truck was at `timeMs`: interpolated along the leg being driven,
 * or held at the latest sample during a silence or between sessions.
 */
export function replayPositionAt(
  timeline: ReplayTimeline,
  timeMs: number
): ReplayPosition {
  const clamped = Math.min(Math.max(timeMs, timeline.startMs), timeline.endMs);

  const sampleIndex = Math.max(
    0,
    lastIndexAtOrBefore(timeline.sampleTimes, clamped)
  );

  const drivenLegCount = lastIndexAtOrBefore(timeline.legEndTimes, clamped) + 1;

  const leg = legAt(timeline, clamped);
  const sampleTimeMs = timeline.sampleTimes[sampleIndex] ?? timeline.startMs;
  const samplePosition = timeline.samplePositions[sampleIndex] ?? [0, 0];

  if (!leg) {
    return {
      position: samplePosition,
      sampleTimeMs,
      speedMps: null,
      drivenLegCount,
      currentLeg: null,
    };
  }

  const fraction = (clamped - leg.startMs) / (leg.endMs - leg.startMs);
  const position = interpolate(leg.from, leg.to, fraction);

  return {
    position,
    sampleTimeMs,
    speedMps: leg.speedMps,
    drivenLegCount,
    currentLeg: { sessionId: leg.sessionId, from: leg.from, to: position },
  };
}

/**
 * The replay time after `elapsedMs` of wall-clock time at `speed`x. Silences
 * longer than {@link SKIPPED_SILENCE_MS} are skipped to the next sample so
 * playback does not sit still for minutes; never runs past the end.
 */
export function advanceReplayTime(
  timeline: ReplayTimeline,
  timeMs: number,
  elapsedMs: number,
  speed: number
) {
  const next = Math.min(timeMs + elapsedMs * speed, timeline.endMs);
  const index = lastIndexAtOrBefore(timeline.sampleTimes, next);
  const sampleTime = timeline.sampleTimes[index];
  const nextSampleTime = timeline.sampleTimes[index + 1];

  if (
    sampleTime !== undefined &&
    nextSampleTime !== undefined &&
    nextSampleTime - sampleTime > SKIPPED_SILENCE_MS
  ) {
    return nextSampleTime;
  }

  return next;
}
