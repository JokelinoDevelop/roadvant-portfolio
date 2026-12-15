import { describe, expect, it } from "vitest";

import { formatStopClock } from "./stop-clock";

describe(formatStopClock, () => {
  const stop = {
    appointmentEnd: "2026-09-24T22:00:00Z",
    appointmentStart: "2026-09-24T20:00:00Z", // 10 PM–midnight in Skopje
    timeZone: "Europe/Skopje",
  };

  it("shows only the time on the appointment's local day", () => {
    expect(formatStopClock("2026-09-24T20:30:00Z", stop)).toBe("10:30 PM");
  });

  it("adds the date once the stop's local day has turned, even if UTC's has not", () => {
    expect(formatStopClock("2026-09-24T22:10:00Z", stop)).toBe(
      "Sep 25, 12:10 AM"
    );
  });

  it("adds the date when the stop has no appointment", () => {
    expect(
      formatStopClock("2026-09-24T07:00:00Z", {
        appointmentEnd: null,
        appointmentStart: null,
        timeZone: "UTC",
      })
    ).toBe("Sep 24, 7:00 AM");
  });
});
