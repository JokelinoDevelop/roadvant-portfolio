import { describe, expect, it } from "vitest";

import { feasibilityFor, rankCandidates } from "./candidate-ranking";

const at = (time: string) => new Date(`2026-11-17T${time}:00.000Z`);

describe(feasibilityFor, () => {
  const window = { start: at("14:00"), end: at("16:00") };
  const hour = 3600;

  it("judges arrival against the window's end", () => {
    expect(feasibilityFor(at("12:00"), 2 * hour, window)).toBe("makes_it");
    expect(feasibilityFor(at("13:31"), 2 * hour, window)).toBe("tight");
    expect(feasibilityFor(at("14:00"), 2 * hour, window)).toBe("tight");
    expect(feasibilityFor(at("14:01"), 2 * hour, window)).toBe("late");
  });

  it("has no deadline for a window with only a start, as lateness elsewhere", () => {
    expect(
      feasibilityFor(at("12:30"), 2 * hour, { start: at("14:00"), end: null })
    ).toBe("unknown");
  });

  it("is unknown without an origin, a free-at time or a window", () => {
    expect(feasibilityFor(at("12:00"), null, window)).toBe("unknown");
    expect(feasibilityFor(null, hour, window)).toBe("unknown");

    expect(feasibilityFor(at("12:00"), hour, { start: null, end: null })).toBe(
      "unknown"
    );
  });
});

describe(rankCandidates, () => {
  const free = { status: "free" } as const;
  const onLoad = { status: "on_load" } as const;

  it("orders by feasibility, then drive time with unknown last, then name", () => {
    const ranked = rankCandidates([
      {
        name: "Unknown far",
        driveSeconds: 9000,
        feasibility: "unknown",
        availability: free,
      },
      {
        name: "Nowhere",
        driveSeconds: null,
        feasibility: "unknown",
        availability: free,
      },
      {
        name: "Late close",
        driveSeconds: 600,
        feasibility: "late",
        availability: free,
      },
      {
        name: "Tight",
        driveSeconds: 3000,
        feasibility: "tight",
        availability: free,
      },
      {
        name: "Bea",
        driveSeconds: 5000,
        feasibility: "makes_it",
        availability: free,
      },
      {
        name: "Abe",
        driveSeconds: 5000,
        feasibility: "makes_it",
        availability: free,
      },
      {
        name: "Near",
        driveSeconds: 1200,
        feasibility: "makes_it",
        availability: free,
      },
    ]);

    expect(ranked.map((candidate) => candidate.name)).toStrictEqual([
      "Near",
      "Abe",
      "Bea",
      "Tight",
      "Late close",
      "Unknown far",
      "Nowhere",
    ]);
  });

  it("puts a free driver ahead of a closer one who is on a load, unless only the busy one makes it", () => {
    const ranked = rankCandidates([
      {
        name: "Busy close",
        driveSeconds: 600,
        feasibility: "late",
        availability: onLoad,
      },
      {
        name: "Free far",
        driveSeconds: 9000,
        feasibility: "late",
        availability: free,
      },
      {
        name: "Busy on time",
        driveSeconds: 5000,
        feasibility: "makes_it",
        availability: onLoad,
      },
    ]);

    expect(ranked.map((candidate) => candidate.name)).toStrictEqual([
      "Busy on time",
      "Free far",
      "Busy close",
    ]);
  });
});
