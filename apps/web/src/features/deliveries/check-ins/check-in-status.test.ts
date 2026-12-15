import { describe, expect, it } from "vitest";

import { checkInStatus, standingAnswer } from "./check-in-status";
import type { CheckIn } from "./check-in-status";

const NOW = Date.parse("2026-11-18T12:00:00.000Z");

function minutesFromNow(minutes: number) {
  return new Date(NOW + minutes * 60_000).toISOString();
}

const open: CheckIn = {
  id: "8d5f5a52-3d3e-4b6e-9f6f-1e2a3b4c5d6e",
  trigger: "manual",
  state: "open",
  requestedAt: minutesFromNow(-3),
  expiresAt: minutesFromNow(7),
  answeredAt: null,
  answer: null,
  delayMinutes: null,
  note: null,
};

describe(checkInStatus, () => {
  it("counts the minutes left to reply", () => {
    expect(checkInStatus(open, NOW)).toStrictEqual({
      kind: "waiting",
      minutesLeft: 7,
    });
  });

  it("reads an open check-in past its window as unanswered", () => {
    expect(
      checkInStatus({ ...open, expiresAt: minutesFromNow(-1) }, NOW)
    ).toStrictEqual({ kind: "unanswered" });
  });

  it("shows nothing for a check-in that no longer applies", () => {
    expect(checkInStatus({ ...open, state: "voided" }, NOW)).toStrictEqual({
      kind: "none",
    });
  });
});

describe(standingAnswer, () => {
  const answered: CheckIn = {
    ...open,
    state: "answered",
    answer: "stopped_traffic",
    delayMinutes: 30,
    answeredAt: minutesFromNow(-59),
  };

  it("keeps an answer from the last hour and drops an older one", () => {
    expect(standingAnswer(answered, NOW)?.answer).toBe("stopped_traffic");

    expect(
      standingAnswer({ ...answered, answeredAt: minutesFromNow(-61) }, NOW)
    ).toBeNull();
  });
});
