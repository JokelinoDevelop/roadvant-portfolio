import { describe, expect, it } from "vitest";

import { mergeReplay } from "./visit-replay";
import type { StoredVisit } from "./visit-replay";

const START = Date.parse("2026-11-17T08:00:00.000Z");

function minute(value: number) {
  return new Date(START + value * 60_000);
}

function stored(overrides: Partial<StoredVisit>): StoredVisit {
  return {
    id: "visit",
    placeId: "stop-a",
    enteredAt: minute(10),
    confirmedAt: minute(13),
    lastInsideAt: minute(30),
    exitedAt: null,
    exitPendingSince: null,
    exitPendingPoints: 0,
    ...overrides,
  };
}

describe(mergeReplay, () => {
  it("never changes a closed visit", () => {
    const closed = stored({ exitedAt: minute(30) });

    const merge = mergeReplay([closed], {
      open: [],
      closed: [
        {
          placeId: "stop-a",
          enteredAt: minute(5),
          confirmedAt: minute(8),
          lastInsideAt: minute(45),
          exitedAt: minute(45),
        },
      ],
      discarded: [],
    });

    expect(merge).toStrictEqual({
      corrections: [],
      missedOpen: [],
      missedClosed: [],
    });
  });

  it("moves an open visit's entry earlier when late points show it started sooner", () => {
    const merge = mergeReplay([stored({})], {
      open: [
        {
          placeId: "stop-a",
          enteredAt: minute(6),
          confirmedAt: minute(9),
          lastInsideAt: minute(30),
          exitPendingSince: null,
          exitPendingPoints: 0,
        },
      ],
      closed: [],
      discarded: [],
    });

    expect(merge.corrections).toStrictEqual([
      expect.objectContaining({
        id: "visit",
        enteredAt: minute(6),
        confirmedAt: minute(9),
      }),
    ]);
  });

  it("clears a pending exit when a late point shows the truck was still inside", () => {
    const merge = mergeReplay(
      [stored({ exitPendingSince: minute(31), exitPendingPoints: 1 })],
      {
        open: [
          {
            placeId: "stop-a",
            enteredAt: minute(12),
            confirmedAt: minute(15),
            lastInsideAt: minute(33),
            exitPendingSince: null,
            exitPendingPoints: 0,
          },
        ],
        closed: [],
        discarded: [],
      }
    );

    expect(merge.corrections).toStrictEqual([
      expect.objectContaining({
        lastInsideAt: minute(33),
        exitPendingPoints: 0,
        exitPendingSince: null,
      }),
    ]);
  });

  it("adds a visit the first pass missed and ignores drive-bys", () => {
    const missed = {
      placeId: "stop-b",
      enteredAt: minute(40),
      confirmedAt: minute(43),
      lastInsideAt: minute(50),
      exitedAt: minute(50),
    };

    const merge = mergeReplay([stored({})], {
      open: [],
      closed: [missed],
      discarded: [
        {
          placeId: "stop-c",
          enteredAt: minute(60),
          confirmedAt: null,
          lastInsideAt: minute(61),
          exitPendingSince: null,
          exitPendingPoints: 0,
        },
      ],
    });

    expect(merge).toStrictEqual({
      corrections: [],
      missedOpen: [],
      missedClosed: [missed],
    });
  });
});
