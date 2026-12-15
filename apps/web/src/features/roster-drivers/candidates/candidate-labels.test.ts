import { describe, expect, it } from "vitest";

import type { RosterDriverCandidate } from "../roster-drivers.types";
import {
  approximateTimeLabel,
  distanceLabel,
  driveLabel,
  originLabel,
} from "./candidate-labels";

const now = new Date("2026-11-17T18:00:00.000Z");

function candidate(
  fields: Partial<RosterDriverCandidate> = {}
): RosterDriverCandidate {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Maya Patel",
    truckNumber: null,
    trailerNumber: null,
    offDutyUntil: null,
    hasJoined: true,
    availability: { status: "free", delivery: null, lastLocationAt: null },
    origin: {
      kind: "last_drop",
      city: "Columbus",
      region: "OH",
      at: null,
      coordinates: { latitude: 39.96, longitude: -83 },
    },
    livePosition: null,
    distanceMeters: 67_592,
    driveSeconds: 3960,
    driveSource: "estimated",
    availableAt: now.toISOString(),
    feasibility: "makes_it",
    ...fields,
  };
}

describe("candidate labels", () => {
  it("states distance in miles and marks estimated drives", () => {
    expect(distanceLabel(candidate())).toBe("42 mi away");
    expect(driveLabel(candidate())).toBe("1h 6m drive est.");

    expect(driveLabel(candidate({ driveSource: "routed" }))).toBe(
      "1h 6m drive"
    );

    const nowhere = candidate({
      distanceMeters: null,
      driveSeconds: null,
      driveSource: null,
    });

    expect(distanceLabel(nowhere)).toBeNull();
    expect(driveLabel(nowhere)).toBeNull();
  });

  it("says a driver closer than half a mile is at the pickup", () => {
    const there = candidate({ distanceMeters: 120, driveSeconds: 7 });

    expect(distanceLabel(there)).toBe("At the pickup");
    expect(driveLabel(there)).toBeNull();
  });

  it("names a finishing load with an approximate free time in the organization's zone", () => {
    const finishing = candidate({
      availability: {
        status: "on_load",
        delivery: {
          id: "22222222-2222-4222-8222-222222222222",
          loadNumber: "CRF-1042",
        },
        lastLocationAt: null,
      },
      origin: {
        kind: "current_load_end",
        city: "Springfield",
        region: "OH",
        at: "2026-11-17T20:40:00.000Z",
        coordinates: { latitude: 39.92, longitude: -83.81 },
      },
      availableAt: "2026-11-17T20:40:00.000Z",
    });

    expect(originLabel(finishing, "America/New_York", now)).toBe(
      "finishing CRF-1042 in Springfield OH, about 3:40 PM EST"
    );
  });

  it("adds the day once the free time is not within the next day", () => {
    expect(
      approximateTimeLabel("2026-11-19T15:00:00.000Z", "America/Chicago", now)
    ).toBe("about Nov 19, 9:00 AM CST");
  });

  it("never guesses an unknown origin", () => {
    expect(
      originLabel(
        candidate({
          origin: {
            kind: "unknown",
            city: null,
            region: null,
            at: null,
            coordinates: null,
          },
        }),
        "UTC",
        now
      )
    ).toBe("Location unknown");
  });
});
