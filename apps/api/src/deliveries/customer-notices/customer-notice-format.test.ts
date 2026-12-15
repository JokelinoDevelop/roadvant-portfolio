import { describe, expect, it } from "vitest";

import { formatNoticeEta, formatNoticeWindow } from "./customer-notice-format";

describe(formatNoticeEta, () => {
  it("reads in the stop's zone, not the server's", () => {
    expect(
      formatNoticeEta(new Date("2026-11-25T16:20:00Z"), "America/Denver")
    ).toBe("9:20 AM MST, Wed, Nov 25");
  });

  it("rolls the day over where the stop is", () => {
    expect(
      formatNoticeEta(new Date("2026-11-26T04:30:00Z"), "America/Los_Angeles")
    ).toBe("8:30 PM PST, Wed, Nov 25");
  });
});

describe(formatNoticeWindow, () => {
  const zone = "America/Denver";

  it("names the meridiem once when both ends share it", () => {
    expect(
      formatNoticeWindow(
        new Date("2026-11-25T13:00:00Z"),
        new Date("2026-11-25T15:00:00Z"),
        zone
      )
    ).toBe("6:00–8:00 AM MST");
  });

  it("keeps both meridiems across noon", () => {
    expect(
      formatNoticeWindow(
        new Date("2026-11-25T17:00:00Z"),
        new Date("2026-11-25T20:00:00Z"),
        zone
      )
    ).toBe("10:00 AM–1:00 PM MST");
  });

  it("is null without a window", () => {
    expect(formatNoticeWindow(null, null, zone)).toBeNull();
  });
});
