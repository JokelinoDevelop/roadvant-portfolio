import { describe, expect, it } from "vitest";

import type { DeliveryListItem } from "../deliveries.types";
import { nextStopTiming } from "./dispatch-row";

const scheduledStop: NonNullable<DeliveryListItem["nextStop"]> = {
  appointmentEnd: "2026-11-26T16:00:00.000Z",
  appointmentStart: "2026-11-26T14:00:00.000Z",
  arrivedAt: null,
  departedAt: null,
  id: "stop-1",
  locationName: "Riverbend Foods",
  position: 0,
  timeZone: "America/Chicago",
  type: "pickup",
};

describe(nextStopTiming, () => {
  // Wednesday 10 November 2026, 11:00 in Chicago.
  const now = Date.parse("2026-11-10T17:00:00.000Z");

  it("names a later day with the hour its window opens, on the stop's clock", () => {
    expect(
      nextStopTiming(
        {
          ...scheduledStop,
          appointmentEnd: "2026-11-13T16:00:00.000Z",
          appointmentStart: "2026-11-13T14:00:00.000Z",
        },
        now
      )
    ).toBe("Pickup Fri 8:00 AM");
  });

  it("says tomorrow in lower case, mid-sentence", () => {
    expect(
      nextStopTiming(
        {
          ...scheduledStop,
          appointmentEnd: "2026-11-11T22:00:00.000Z",
          appointmentStart: "2026-11-11T20:30:00.000Z",
          type: "dropoff",
        },
        now
      )
    ).toBe("Drop tomorrow 2:30 PM");
  });
});
