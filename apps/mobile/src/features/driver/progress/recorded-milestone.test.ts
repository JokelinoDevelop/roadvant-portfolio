import { describe, expect, it } from "vitest";

import { recordedMilestoneLabel } from "./recorded-milestone";

describe(recordedMilestoneLabel, () => {
  it("marks a time detected from location so the driver knows no tap is needed", () => {
    expect(
      recordedMilestoneLabel(
        "arrival",
        "2026-11-17T15:42:00.000Z",
        "detected",
        "America/Chicago"
      )
    ).toMatch(/^Arrived 9:42\sAM(?: \w+)? \(automatic\)$/u);
  });

  it("leaves tapped and dispatcher times unmarked", () => {
    expect(
      recordedMilestoneLabel(
        "departure",
        "2026-11-17T15:42:00.000Z",
        "driver",
        "America/Chicago"
      )
    ).toMatch(/^Departed 9:42\sAM(?: \w+)?$/u);

    expect(
      recordedMilestoneLabel(
        "departure",
        "2026-11-17T15:42:00.000Z",
        null,
        "America/Chicago"
      )
    ).toMatch(/^Departed 9:42\sAM(?: \w+)?$/u);
  });
});
