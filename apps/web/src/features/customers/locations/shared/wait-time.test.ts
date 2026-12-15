import { describe, expect, it } from "vitest";

import { waitTimeLabel, windowShorterThanWait } from "./wait-time";

const usual = { visitCount: 18, typicalMinutes: 160 };

describe(waitTimeLabel, () => {
  it("states the typical stay with how many visits it rests on", () => {
    expect(waitTimeLabel(usual)).toBe("Usually 2 h 40 min (18 visits)");

    expect(waitTimeLabel({ visitCount: 4, typicalMinutes: 45 })).toBe(
      "Usually 45 min (4 visits)"
    );
  });

  it("shows nothing below three visits", () => {
    expect(waitTimeLabel({ visitCount: 2, typicalMinutes: 160 })).toBeNull();
    expect(waitTimeLabel(null)).toBeNull();
  });
});

describe(windowShorterThanWait, () => {
  it("warns when the window is shorter than the typical stay", () => {
    expect(
      windowShorterThanWait(
        { start: "2026-11-20T08:00", end: "2026-11-20T10:00" },
        usual
      )
    ).toBeTruthy();

    expect(
      windowShorterThanWait(
        { start: "2026-11-20T08:00", end: "2026-11-20T11:00" },
        usual
      )
    ).toBeFalsy();
  });

  it("stays quiet without a full window or enough visits", () => {
    expect(
      windowShorterThanWait({ start: "2026-11-20T08:00", end: "" }, usual)
    ).toBeFalsy();

    expect(
      windowShorterThanWait(
        { start: "2026-11-20T08:00", end: "2026-11-20T09:00" },
        { visitCount: 1, typicalMinutes: 300 }
      )
    ).toBeFalsy();
  });
});
