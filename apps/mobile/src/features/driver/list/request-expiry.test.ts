import { describe, expect, it } from "vitest";

import { requestExpiryLabel } from "./request-expiry";

const now = new Date("2026-11-10T12:00:00.000Z");

const inMinutes = (minutes: number) =>
  new Date(now.getTime() + minutes * 60_000).toISOString();

describe(requestExpiryLabel, () => {
  it("counts down in hours, then minutes in the final hour", () => {
    expect(requestExpiryLabel(inMinutes(4 * 60 + 30), now)).toBe(
      "Expires in 4h"
    );

    expect(requestExpiryLabel(inMinutes(45), now)).toBe("Expires in 45m");
  });

  it("stays quiet outside the final day and without an expiry", () => {
    expect(requestExpiryLabel(inMinutes(24 * 60), now)).toBe("Expires in 24h");
    expect(requestExpiryLabel(inMinutes(24 * 60 + 1), now)).toBeNull();
    expect(requestExpiryLabel(null, now)).toBeNull();
  });

  it("reports an offer that has lapsed as expired", () => {
    expect(requestExpiryLabel(inMinutes(0), now)).toBe("Expired");
  });
});
