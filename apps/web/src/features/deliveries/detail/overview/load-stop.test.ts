import { describe, expect, it } from "vitest";

import { createDeliveryFixture } from "../../shared/testing/delivery-fixture";
import { createStopFixture } from "../../shared/testing/stop-fixture";
import { nextStepFor } from "../next-step/next-step";
import { stopTimesLine } from "./load-stop";

// 8:00 AM in Denver, where the fixture's stops are.
const NOW = Date.parse("2026-11-25T15:00:00.000Z");

const at = (offsetMinutes: number) =>
  new Date(NOW + offsetMinutes * 60_000).toISOString();

describe(stopTimesLine, () => {
  it("sums up a finished stop, a stop the truck is at and the late next stop", () => {
    const pickup = createStopFixture(0, {
      arrivedAt: at(-300),
      departedAt: at(-240),
    });

    const onSite = createStopFixture(1, { arrivedAt: at(-30) });

    const late = createStopFixture(2, {
      appointmentEnd: at(-45),
      appointmentStart: at(-165),
    });

    const step = nextStepFor(
      createDeliveryFixture({ status: "active", stops: [pickup, late] }),
      NOW
    );

    expect([
      stopTimesLine(pickup, step, "Mei Tanaka"),
      stopTimesLine(onSite, step, null),
      stopTimesLine(late, step, null),
      stopTimesLine(createStopFixture(3), step, null),
    ]).toStrictEqual([
      "Arrived 3:00 AM, left 4:00 AM, 1h on site · signed by Mei Tanaka",
      "Arrived 7:30 AM",
      "Window closed 7:15 AM, 45m behind",
      null,
    ]);
  });
});
