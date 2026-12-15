import { describe, expect, it } from "vitest";

import { createDeliveryFixture } from "../../shared/testing/delivery-fixture";
import { createStopFixture } from "../../shared/testing/stop-fixture";
import { sortAndNumberStopsByPosition } from "../../stops/stop-format";
import { nextStepFor } from "../next-step/next-step";
import { buildLoadStops } from "./load-stops";

const NOW = Date.parse("2026-11-25T15:00:00.000Z");

const at = (offsetMinutes: number) =>
  new Date(NOW + offsetMinutes * 60_000).toISOString();

/** The rows as short labels: "stop 1 done", "drive current, late". */
function rows(overrides: Parameters<typeof createDeliveryFixture>[0]) {
  const delivery = createDeliveryFixture(overrides);

  return buildLoadStops(
    delivery,
    sortAndNumberStopsByPosition(delivery.stops),
    nextStepFor(delivery, NOW)
  ).map((row) =>
    row.kind === "stop"
      ? `stop ${row.stop.number} ${row.state}`
      : `drive ${row.progress}${row.late ? ", late" : ""}`
  );
}

const departedPickup = createStopFixture(0, {
  arrivedAt: at(-300),
  departedAt: at(-280),
});

describe(buildLoadStops, () => {
  it("puts the truck on the drive to a stop it has left for, late with that stop", () => {
    expect(
      rows({
        status: "active",
        stops: [
          departedPickup,
          createStopFixture(1, {
            appointmentEnd: at(-45),
            appointmentStart: at(-165),
          }),
          createStopFixture(2),
        ],
      })
    ).toStrictEqual([
      "stop 1 done",
      "drive current, late",
      "stop 2 late",
      "drive planned",
      "stop 3 upcoming",
    ]);
  });

  it("keeps a visited stop the truck has not left as the one being worked", () => {
    expect(
      rows({
        status: "active",
        stops: [departedPickup, createStopFixture(1, { arrivedAt: at(-30) })],
      })
    ).toStrictEqual(["stop 1 done", "drive done", "stop 2 next"]);
  });

  it("shows a missed pickup window as late on a load still being planned", () => {
    expect(
      rows({
        currentRequest: null,
        status: "draft",
        stops: [
          createStopFixture(0, {
            appointmentEnd: at(-45),
            appointmentStart: at(-165),
          }),
          createStopFixture(1),
        ],
      })
    ).toStrictEqual(["stop 1 late", "drive planned", "stop 2 upcoming"]);
  });

  it("shows no drive under way once the load is cancelled", () => {
    expect(
      rows({
        status: "cancelled",
        stops: [departedPickup, createStopFixture(1)],
      })
    ).toStrictEqual(["stop 1 done", "drive planned", "stop 2 upcoming"]);
  });
});
