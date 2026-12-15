import { describe, expect, it } from "vitest";

import {
  advanceReplayTime,
  buildReplayTimeline,
  replayPositionAt,
} from "./replay-timeline";
import type { ReplayTimeline } from "./replay-timeline";

const start = Date.parse("2026-11-01T08:00:00.000Z");
const minute = 60_000;

function point(sessionId: string, minutes: number, longitude: number) {
  return {
    sessionId,
    sequence: minutes,
    capturedAt: new Date(start + minutes * minute).toISOString(),
    longitude,
    latitude: 0,
  };
}

function timelineOf(points: ReturnType<typeof point>[]): ReplayTimeline {
  const timeline = buildReplayTimeline(points);

  if (!timeline) {
    throw new Error("Expected a timeline");
  }

  return timeline;
}

describe(buildReplayTimeline, () => {
  it("has nothing to play without samples", () => {
    expect(buildReplayTimeline([])).toBeNull();
  });

  it("never connects samples of different sessions or across a long gap", () => {
    const timeline = timelineOf([
      point("a", 0, 0),
      point("b", 1, 1),
      point("a", 2, 0.01),
      // Five minutes after the previous "a" sample: too far apart to connect.
      point("a", 7, 0.02),
    ]);

    expect(
      timeline.legs.map((leg) => [leg.sessionId, leg.startMs, leg.endMs])
    ).toStrictEqual([["a", start, start + 2 * minute]]);
  });
});

describe(replayPositionAt, () => {
  // One leg per minute along the equator, then a 10-minute silence.
  const timeline = timelineOf([
    point("a", 0, 0),
    point("a", 1, 0.01),
    point("a", 2, 0.02),
    point("a", 12, 0.03),
  ]);

  it("interpolates along the leg being driven and reports its speed", () => {
    const halfway = replayPositionAt(timeline, start + 1.5 * minute);

    expect(halfway.position[0]).toBeCloseTo(0.015, 6);
    expect(halfway.sampleTimeMs).toBe(start + minute);
    expect(halfway.drivenLegCount).toBe(1);
    // 0.01° of longitude at the equator is about 1.11 km in one minute.
    expect(halfway.speedMps).toBeCloseTo(1113.2 / 60, 0);
    expect(halfway.currentLeg?.to).toStrictEqual(halfway.position);
  });

  it("holds the last sample with no speed during a silence", () => {
    const silent = replayPositionAt(timeline, start + 7 * minute);

    expect(silent.position).toStrictEqual([0.02, 0]);
    expect(silent.speedMps).toBeNull();
    expect(silent.currentLeg).toBeNull();
    expect(silent.drivenLegCount).toBe(2);
  });

  it("clamps moments outside the recording to its ends", () => {
    expect(replayPositionAt(timeline, start - minute).position).toStrictEqual([
      0, 0,
    ]);

    expect(
      replayPositionAt(timeline, start + 60 * minute).position
    ).toStrictEqual([0.03, 0]);
  });
});

describe(advanceReplayTime, () => {
  const timeline = timelineOf([
    point("a", 0, 0),
    point("a", 1, 0.01),
    point("a", 31, 0.02),
    point("a", 32, 0.03),
  ]);

  it("advances by elapsed wall-clock time times the speed", () => {
    expect(advanceReplayTime(timeline, start, 500, 60)).toBe(start + 30_000);
  });

  it("jumps over a long silence to the next sample", () => {
    expect(advanceReplayTime(timeline, start + minute, 100, 60)).toBe(
      start + 31 * minute
    );
  });

  it("stops at the end of the recording", () => {
    expect(advanceReplayTime(timeline, start + 31 * minute, 10_000, 300)).toBe(
      start + 32 * minute
    );
  });
});
