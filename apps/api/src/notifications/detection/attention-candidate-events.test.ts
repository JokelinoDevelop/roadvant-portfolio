import { describe, expect, it } from "vitest";

import { attentionCandidateEvents } from "./attention-candidate-events";
import type { AttentionCandidate } from "./attention-candidates.repository";

const NOW_MS = Date.parse("2026-11-16T10:01:00Z");

const candidate: AttentionCandidate = {
  deliveryId: "delivery-1",
  organizationId: "organization-1",
  loadNumber: "L-100",
  nextStop: { id: "stop-1", locationName: null, position: 1 },
  latestRequest: {
    id: "request-1",
    email: "driver@example.com",
    driverName: null,
  },
  lastSignalAt: new Date("2026-11-16T10:00:00Z"),
  routeOffSince: null,
  stationarySince: null,
  stationaryLatitude: null,
  stationaryLongitude: null,
  stationaryPointAt: null,
  runningLate: false,
  requestExpired: false,
  noLocation: false,
  delayNoticeDue: false,
};

describe(attentionCandidateEvents, () => {
  it("builds one notification per matching rule", () => {
    const events = attentionCandidateEvents(
      {
        ...candidate,
        runningLate: true,
        noLocation: true,
      },
      NOW_MS
    );

    expect(events.map((event) => event.kind)).toStrictEqual([
      "running_late",
      "location_lost",
    ]);

    expect(events[0]?.payload).toStrictEqual({
      loadNumber: "L-100",
      stopId: "stop-1",
      stopLabel: "Stop 2",
    });
  });

  it("says how long the truck has been off its route in the running-late text", () => {
    const [late] = attentionCandidateEvents(
      {
        ...candidate,
        runningLate: true,
        routeOffSince: new Date("2026-11-16T09:35:00Z"),
      },
      NOW_MS
    );

    expect(late?.payload).toMatchObject({ offRouteMinutes: 25 });

    // Under ten minutes off route is not worth mentioning.
    const [brief] = attentionCandidateEvents(
      {
        ...candidate,
        runningLate: true,
        routeOffSince: new Date("2026-11-16T09:55:00Z"),
      },
      NOW_MS
    );

    expect(brief?.payload).not.toHaveProperty("offRouteMinutes");
  });

  it("says how long the truck has been stopped away from its stops in the running-late text", () => {
    const [late] = attentionCandidateEvents(
      {
        ...candidate,
        runningLate: true,
        stationarySince: new Date("2026-11-16T09:20:00Z"),
        stationaryLatitude: 41.99,
        stationaryLongitude: 21.42,
        stationaryPointAt: new Date("2026-11-16T10:00:00Z"),
      },
      NOW_MS
    );

    expect(late?.payload).toMatchObject({ stoppedMinutes: 40 });
  });

  it("builds nothing for a rule whose subject is missing", () => {
    expect(
      attentionCandidateEvents(
        {
          ...candidate,
          runningLate: true,
          requestExpired: true,
          nextStop: null,
          latestRequest: null,
        },
        NOW_MS
      )
    ).toStrictEqual([]);
  });
});
