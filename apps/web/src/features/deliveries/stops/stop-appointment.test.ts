import { describe, expect, it } from "vitest";

import {
  stopLocalDateTimeToUtcTimestamp,
  utcTimestampToStopLocalDateTime,
} from "./stop-time";

describe("stop appointment time zones", () => {
  it("sends the selected stop's local appointment as an absolute instant", () => {
    expect(
      stopLocalDateTimeToUtcTimestamp("2026-09-24T09:00", "Europe/Skopje")
    ).toBe("2026-09-24T07:00:00Z");

    expect(
      utcTimestampToStopLocalDateTime("2026-09-24T07:00:00Z", "Europe/Skopje")
    ).toBe("2026-09-24T09:00:00");
  });

  it("rejects a nonexistent local time at a daylight-saving transition", () => {
    expect(() =>
      stopLocalDateTimeToUtcTimestamp("2026-03-29T02:30", "Europe/Skopje")
    ).toThrow(RangeError);
  });
});
