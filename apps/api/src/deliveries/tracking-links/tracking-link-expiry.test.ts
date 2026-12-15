import { describe, expect, it } from "vitest";

import {
  TRACKING_LINK_RETENTION_AFTER_TERMINAL_MS,
  isWithinTrackingLinkWindow,
} from "./tracking-link-expiry";

const endedAt = new Date("2026-11-01T12:00:00.000Z");

function after(ms: number) {
  return new Date(endedAt.getTime() + ms);
}

describe(isWithinTrackingLinkWindow, () => {
  it("never closes the window for an open delivery", () => {
    expect(
      isWithinTrackingLinkWindow(
        { completedAt: null, cancelledAt: null },
        new Date("2030-01-01T00:00:00.000Z")
      )
    ).toBeTruthy();
  });

  it.each(["completedAt", "cancelledAt"] as const)(
    "keeps working until seven days after %s, then closes",
    (field) => {
      const delivery = {
        completedAt: null,
        cancelledAt: null,
        [field]: endedAt,
      };

      expect(
        isWithinTrackingLinkWindow(
          delivery,
          after(TRACKING_LINK_RETENTION_AFTER_TERMINAL_MS - 1)
        )
      ).toBeTruthy();

      expect(
        isWithinTrackingLinkWindow(
          delivery,
          after(TRACKING_LINK_RETENTION_AFTER_TERMINAL_MS)
        )
      ).toBeFalsy();
    }
  );
});
