import { describe, expect, it } from "vitest";

import { allowsAutomaticCheckIn, manualCheckInBlocker } from "./check-in.rules";
import type { CheckInContext } from "./check-in.rules";

const NOW = Date.parse("2026-11-18T12:00:00.000Z");

function minutesAgo(minutes: number) {
  return new Date(NOW - minutes * 60_000);
}

const onTheRoad: CheckInContext = {
  deliveryStatus: "active",
  assignment: { startedAt: minutesAgo(120) },
  hasOpenCheckIn: false,
  lastAutomaticRequestedAt: null,
  lastAnsweredAt: null,
};

describe(manualCheckInBlocker, () => {
  it("lets a dispatcher ask a driver on the road", () => {
    expect(manualCheckInBlocker(onTheRoad)).toBeNull();
  });

  it("needs a driver who has started the load", () => {
    expect(
      manualCheckInBlocker({ ...onTheRoad, assignment: { startedAt: null } })
    ).toBe("no_driver_on_the_road");

    expect(manualCheckInBlocker({ ...onTheRoad, assignment: null })).toBe(
      "no_driver_on_the_road"
    );

    expect(
      manualCheckInBlocker({ ...onTheRoad, deliveryStatus: "completed" })
    ).toBe("no_driver_on_the_road");
  });

  it("keeps one check-in open at a time, even after a recent answer", () => {
    expect(manualCheckInBlocker({ ...onTheRoad, hasOpenCheckIn: true })).toBe(
      "already_open"
    );

    expect(
      manualCheckInBlocker({ ...onTheRoad, lastAnsweredAt: minutesAgo(5) })
    ).toBeNull();
  });
});

describe(allowsAutomaticCheckIn, () => {
  it("asks at most once an hour", () => {
    expect(
      allowsAutomaticCheckIn(
        { ...onTheRoad, lastAutomaticRequestedAt: minutesAgo(59) },
        NOW
      )
    ).toBeFalsy();

    expect(
      allowsAutomaticCheckIn(
        { ...onTheRoad, lastAutomaticRequestedAt: minutesAgo(60) },
        NOW
      )
    ).toBeTruthy();
  });

  it("does not ask while an answer from the last hour stands", () => {
    expect(
      allowsAutomaticCheckIn(
        { ...onTheRoad, lastAnsweredAt: minutesAgo(30) },
        NOW
      )
    ).toBeFalsy();
  });

  it("never asks when a dispatcher could not", () => {
    expect(
      allowsAutomaticCheckIn({ ...onTheRoad, hasOpenCheckIn: true }, NOW)
    ).toBeFalsy();
  });
});
