import { describe, expect, it } from "vitest";

import {
  applyRegionEvent,
  EMPTY_PROXIMITY,
  MAX_REGIONS,
  pickupArrivalAction,
  PRECISE_LINGER_MS,
  proximityRegions,
  pruneToRegions,
  samplingProfileFor,
} from "./tracking-proximity";

const NOW = Date.parse("2026-11-17T15:00:00Z");
const HERE = { latitude: 41.99, longitude: 21.42 };

describe(proximityRegions, () => {
  it("watches the recorded delivery's stops not yet departed, in plan order, within the OS limit", () => {
    const stops = Array.from({ length: 25 }, (_, index) => ({
      id: `stop-${index}`,
      coordinates: index === 2 ? null : HERE,
      departedAt: index === 0 ? "2026-11-17T14:00:00Z" : null,
    }));

    const regions = proximityRegions({
      recording: { requestId: "request", stops },
      upcoming: [
        {
          requestId: "other",
          coordinates: HERE,
          appointmentStart: "2026-11-17T16:00:00Z",
          timeZone: "UTC",
        },
      ],
      now: NOW,
    });

    expect(regions).toHaveLength(MAX_REGIONS);

    expect(regions[0]).toMatchObject({
      identifier: "near:stop-1",
      radius: 2000,
    });

    expect(regions[1]?.identifier).toBe("near:stop-3");
  });

  it("watches only today's pickups (in the pickup's zone) when nothing is recording", () => {
    const regions = proximityRegions({
      recording: null,
      upcoming: [
        {
          requestId: "today",
          coordinates: HERE,
          // 23:30 on the 17th in Chicago is already the 18th in UTC.
          appointmentStart: "2026-11-18T05:30:00Z",
          timeZone: "America/Chicago",
        },
        {
          requestId: "tomorrow",
          coordinates: HERE,
          appointmentStart: "2026-11-18T15:00:00Z",
          timeZone: "America/Chicago",
        },
        {
          requestId: "unplaced",
          coordinates: null,
          appointmentStart: "2026-11-17T16:00:00Z",
          timeZone: "UTC",
        },
        {
          requestId: "unscheduled",
          coordinates: HERE,
          appointmentStart: null,
          timeZone: "UTC",
        },
      ],
      now: NOW,
    });

    expect(regions).toStrictEqual([
      {
        ...HERE,
        identifier: "pickup:today",
        radius: 5000,
        notifyOnEnter: true,
        notifyOnExit: false,
      },
    ]);
  });
});

describe("sampling near stops", () => {
  it("samples precisely from entering a stop's region until leaving it", () => {
    const entered = applyRegionEvent(EMPTY_PROXIMITY, {
      kind: "enter",
      identifier: "near:a",
    });

    expect(samplingProfileFor(entered, NOW)).toBe("precise");

    const left = applyRegionEvent(entered, {
      kind: "exit",
      identifier: "near:a",
    });

    expect(samplingProfileFor(left, NOW)).toBe("normal");
  });

  it("ignores pickup regions and unknown identifiers", () => {
    expect(
      applyRegionEvent(EMPTY_PROXIMITY, {
        kind: "enter",
        identifier: "pickup:request",
      })
    ).toBe(EMPTY_PROXIMITY);

    expect(
      applyRegionEvent(EMPTY_PROXIMITY, { kind: "enter", identifier: "other" })
    ).toBe(EMPTY_PROXIMITY);
  });

  it("keeps precise sampling for 30 minutes after departing a stop while still nearby", () => {
    const near = { nearStopIds: ["a"], lingerUntil: null };

    // The departure removes stop "a" from the watched regions.
    const departed = pruneToRegions(near, [], NOW);

    expect(departed.nearStopIds).toStrictEqual([]);

    expect(samplingProfileFor(departed, NOW + PRECISE_LINGER_MS - 1)).toBe(
      "precise"
    );

    expect(samplingProfileFor(departed, NOW + PRECISE_LINGER_MS)).toBe(
      "normal"
    );
  });
});

describe(pickupArrivalAction, () => {
  it.each([
    { recording: true, autoStart: true, expected: "none" },
    { recording: false, autoStart: false, expected: "prompt" },
    { recording: false, autoStart: true, expected: "start" },
  ] as const)(
    "recording $recording, automatic start $autoStart: $expected",
    ({ recording, autoStart, expected }) => {
      expect(pickupArrivalAction({ recording, autoStart })).toBe(expected);
    }
  );
});
