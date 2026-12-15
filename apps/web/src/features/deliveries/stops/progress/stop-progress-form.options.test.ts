import { describe, expect, it } from "vitest";

import { createStopFixture } from "../../shared/testing/stop-fixture";
import { createStopProgressFormState } from "./stop-progress-form.options";

describe(createStopProgressFormState, () => {
  // Friday 4 December 2026, 23:30 in Denver; already Saturday in UTC.
  const now = Date.parse("2026-12-05T06:30:00.000Z");

  const hoursAgo = (hours: number) =>
    new Date(now - hours * 3_600_000).toISOString();

  const stopWhoseWindowEnded = (hours: number) =>
    createStopFixture(1, {
      appointmentEnd: hoursAgo(hours),
      appointmentStart: hoursAgo(hours + 2),
    });

  it("opens an arrival long after its window on a time to type, dated today where the stop is", () => {
    expect(
      createStopProgressFormState(stopWhoseWindowEnded(2), "arrival", now)
        .defaultValues
    ).toStrictEqual({ entryMode: "manual", value: "2026-12-04T" });
  });

  it("keeps one click on Now while the window is open or just closed", () => {
    for (const stop of [
      stopWhoseWindowEnded(0.5),
      stopWhoseWindowEnded(-1),
      createStopFixture(1),
    ]) {
      expect(
        createStopProgressFormState(stop, "arrival", now).defaultValues
      ).toStrictEqual({ entryMode: "now", value: "" });
    }
  });

  it("records a departure as now however old the window: the truck is leaving", () => {
    const stop = { ...stopWhoseWindowEnded(5), arrivedAt: hoursAgo(1) };

    expect(
      createStopProgressFormState(stop, "departure", now).defaultValues
    ).toStrictEqual({ entryMode: "now", value: "" });
  });
});
