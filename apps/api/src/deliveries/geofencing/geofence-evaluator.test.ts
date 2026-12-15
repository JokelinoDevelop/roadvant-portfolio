import { describe, expect, it } from "vitest";

import {
  evaluablePoints,
  evaluateVisits,
  STOP_VISIT_RULES,
  usablePoints,
} from "./geofence-evaluator";
import type { FlaggedPoint, OpenVisit } from "./geofence-evaluator";

const START = Date.parse("2026-11-17T08:00:00.000Z");
const STOP = "stop-a";
const OTHER = "stop-b";

type Where = "inside" | "edge" | "outside";

/** A point `minutes` after START; "edge" is inside the exit boundary only. */
function point(
  minutes: number,
  where: Where,
  options: { place?: string; sequence?: number; accuracy?: number | null } = {}
): FlaggedPoint {
  const place = options.place ?? STOP;

  return {
    sessionId: "session",
    sequence: options.sequence ?? Math.round(minutes * 4),
    capturedAt: new Date(START + minutes * 60_000),
    receivedAt: new Date(START + minutes * 60_000),
    latitude: 45,
    longitude: 21,
    accuracy: options.accuracy ?? 10,
    insideArrival: where === "inside" ? [place] : [],
    insideExit: where === "outside" ? [] : [place],
  };
}

function minute(value: number) {
  return new Date(START + value * 60_000);
}

describe(evaluateVisits, () => {
  it("forgets a truck that passes through without staying (drive-by)", () => {
    const evaluation = evaluateVisits(
      [],
      [
        point(0, "inside"),
        point(1, "inside"),
        point(2, "outside"),
        point(3, "outside"),
      ],
      STOP_VISIT_RULES
    );

    expect(evaluation).toStrictEqual({
      open: [],
      closed: [],
      discarded: [expect.objectContaining({ placeId: STOP })],
    });
  });

  it("confirms after the dwell and closes at the last inside point once the exit is confirmed", () => {
    const evaluation = evaluateVisits(
      [],
      [
        point(0, "inside"),
        point(1, "inside"),
        point(3, "inside"),
        point(40, "inside"),
        point(41, "outside"),
        point(42, "outside"),
      ],
      STOP_VISIT_RULES
    );

    expect(evaluation.closed).toStrictEqual([
      {
        placeId: STOP,
        enteredAt: minute(0),
        confirmedAt: minute(3),
        lastInsideAt: minute(40),
        exitedAt: minute(40),
      },
    ]);
  });

  it("does not exit on jitter across the arrival boundary that stays within the exit boundary", () => {
    const evaluation = evaluateVisits(
      [],
      [
        point(0, "inside"),
        point(4, "inside"),
        point(5, "edge"),
        point(6, "inside"),
        point(7, "edge"),
        point(8, "edge"),
      ],
      STOP_VISIT_RULES
    );

    expect(evaluation.closed).toStrictEqual([]);

    expect(evaluation.open).toStrictEqual([
      expect.objectContaining({
        enteredAt: minute(0),
        lastInsideAt: minute(8),
      }),
    ]);
  });

  it("keeps a visit open across a silence while inside", () => {
    const evaluation = evaluateVisits(
      [],
      [point(0, "inside"), point(5, "inside"), point(95, "inside")],
      STOP_VISIT_RULES
    );

    expect(evaluation.open).toStrictEqual([
      expect.objectContaining({
        enteredAt: minute(0),
        lastInsideAt: minute(95),
      }),
    ]);
  });

  it("does not let one stray outside point end the visit", () => {
    const evaluation = evaluateVisits(
      [],
      [
        point(0, "inside"),
        point(5, "inside"),
        point(6, "outside"),
        point(7, "inside"),
      ],
      STOP_VISIT_RULES
    );

    expect(evaluation.closed).toStrictEqual([]);

    expect(evaluation.open[0]).toMatchObject({
      exitPendingPoints: 0,
      exitPendingSince: null,
    });
  });

  it("records a return visit as a second visit", () => {
    const evaluation = evaluateVisits(
      [],
      [
        point(0, "inside"),
        point(5, "inside"),
        point(6, "outside"),
        point(7, "outside"),
        point(30, "inside"),
        point(40, "inside"),
      ],
      STOP_VISIT_RULES
    );

    expect(evaluation.closed).toHaveLength(1);

    expect(evaluation.open).toStrictEqual([
      expect.objectContaining({
        enteredAt: minute(30),
        confirmedAt: minute(40),
      }),
    ]);
  });

  it("tracks two stops with overlapping areas independently", () => {
    const both = (minutes: number): FlaggedPoint => ({
      ...point(minutes, "inside"),
      insideArrival: [STOP, OTHER],
      insideExit: [STOP, OTHER],
    });

    const evaluation = evaluateVisits(
      [],
      [both(0), both(5), point(6, "inside"), point(7, "inside")],
      STOP_VISIT_RULES
    );

    expect(evaluation.open).toStrictEqual([
      expect.objectContaining({ placeId: STOP, confirmedAt: minute(5) }),
    ]);

    expect(evaluation.closed).toStrictEqual([
      expect.objectContaining({ placeId: OTHER, exitedAt: minute(5) }),
    ]);
  });

  it("continues a visit stored by an earlier evaluation, its pending exit included", () => {
    const stored: OpenVisit = {
      placeId: STOP,
      enteredAt: minute(0),
      confirmedAt: minute(3),
      lastInsideAt: minute(20),
      exitPendingSince: minute(21),
      exitPendingPoints: 1,
    };

    const evaluation = evaluateVisits(
      [stored],
      [point(22, "outside")],
      STOP_VISIT_RULES
    );

    expect(evaluation.closed).toStrictEqual([
      expect.objectContaining({ enteredAt: minute(0), exitedAt: minute(20) }),
    ]);
  });

  it("handles dense points near a stop and sparse ones elsewhere alike", () => {
    const dense = Array.from({ length: 24 }, (_, index) =>
      point(index / 4, "inside")
    );

    const evaluation = evaluateVisits(
      [],
      [
        ...dense,
        point(6, "inside"),
        point(6.25, "outside"),
        point(6.5, "outside"),
      ],
      STOP_VISIT_RULES
    );

    expect(evaluation.closed).toStrictEqual([
      expect.objectContaining({ confirmedAt: minute(3), exitedAt: minute(6) }),
    ]);
  });
});

describe(usablePoints, () => {
  it("drops low-accuracy fixes and those after the session's cutoff", () => {
    const points = [
      point(0, "inside", { accuracy: 20 }),
      point(1, "inside", { accuracy: 500 }),
      point(2, "inside", { accuracy: null }),
      point(3, "inside", { accuracy: 20 }),
    ];

    expect(
      usablePoints(points, START + 2 * 60_000).map(
        (usable) => usable.capturedAt
      )
    ).toStrictEqual([minute(0), minute(2)]);
  });
});

describe(evaluablePoints, () => {
  const now = new Date(START + 60 * 60_000);

  function received(sequence: number, minutesAgo: number) {
    return {
      sequence,
      receivedAt: new Date(now.getTime() - minutesAgo * 60_000),
    };
  }

  it("stops at a missing sequence while a later point is recent", () => {
    expect(
      evaluablePoints(
        [received(5, 1), received(6, 1), received(8, 1)],
        4,
        now
      ).map((evaluable) => evaluable.sequence)
    ).toStrictEqual([5, 6]);
  });

  it("treats a gap as never sent once the point after it waited out the grace", () => {
    expect(
      evaluablePoints(
        [received(5, 9), received(8, 6), received(9, 1)],
        4,
        now
      ).map((evaluable) => evaluable.sequence)
    ).toStrictEqual([5, 8, 9]);
  });

  it("starts from the first point when nothing was evaluated yet", () => {
    expect(evaluablePoints([received(3, 0)], null, now)).toHaveLength(1);
  });
});
