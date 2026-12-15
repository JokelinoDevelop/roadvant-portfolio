import { describe, expect, it } from "vitest";

import { expectedArrivalInstant } from "./notify-customer-form.options";

describe(expectedArrivalInstant, () => {
  // Friday 4 December 2026, 10:00 in New York.
  const now = Date.parse("2026-12-04T15:00:00.000Z");
  const zone = "America/New_York";

  it("reads the typed time on the stop's clock, not the dispatcher's", () => {
    expect(expectedArrivalInstant("2026-12-04T15:30", zone, now)).toBe(
      "2026-12-04T20:30:00Z"
    );
  });

  it("has no instant for a time that has passed, so the email cannot promise it", () => {
    expect(expectedArrivalInstant("2026-12-04T09:59", zone, now)).toBeNull();
  });

  it("has no instant until a time is typed beside the date", () => {
    expect(expectedArrivalInstant("2026-12-04T", zone, now)).toBeNull();
    expect(expectedArrivalInstant("", zone, now)).toBeNull();
  });

  it("refuses an hour the stop's clock skips", () => {
    // New York springs forward at 2:00 on 14 March 2027.
    expect(expectedArrivalInstant("2027-03-14T02:30", zone, now)).toBeNull();
  });
});
