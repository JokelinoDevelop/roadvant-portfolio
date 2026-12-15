import { describe, expect, it } from "vitest";

import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import { createStopFixture } from "../shared/testing/stop-fixture";
import { loadStatusLine } from "./load-status";
import { nextStepFor } from "./next-step/next-step";

// 8:00 AM in Denver, where the fixture's stops are.
const NOW = Date.parse("2026-11-25T15:00:00.000Z");

const at = (offsetMinutes: number) =>
  new Date(NOW + offsetMinutes * 60_000).toISOString();

function statusLine(overrides: Parameters<typeof createDeliveryFixture>[0]) {
  const delivery = createDeliveryFixture(overrides);

  return loadStatusLine(delivery, nextStepFor(delivery, NOW), NOW);
}

describe(loadStatusLine, () => {
  it("says where the truck is and since when while it is on site", () => {
    expect(
      statusLine({
        status: "active",
        stops: [
          createStopFixture(0, { arrivedAt: at(-30) }),
          createStopFixture(1),
        ],
      })
    ).toBe("At Stop 1 since 7:30 AM · 30m");
  });

  it("says how late the next stop is and that the customer has not been told", () => {
    expect(
      statusLine({
        status: "active",
        stops: [
          createStopFixture(0, { arrivedAt: at(-300), departedAt: at(-280) }),
          createStopFixture(1, {
            appointmentEnd: at(-45),
            appointmentStart: at(-165),
          }),
        ],
      })
    ).toBe("Drop-off at Stop 2 is 45m late · customer not told");
  });

  it("says when the customer was told about the stop that is late", () => {
    expect(
      statusLine({
        lastCustomerNotice: {
          etaAt: at(30),
          recipients: ["ops@example.com"],
          sentAt: at(-10),
          stopId: "stop-1",
        },
        status: "active",
        stops: [
          createStopFixture(0, { arrivedAt: at(-300), departedAt: at(-280) }),
          createStopFixture(1, {
            appointmentEnd: at(-45),
            appointmentStart: at(-165),
          }),
        ],
      })
    ).toBe("Drop-off at Stop 2 is 45m late · customer told 7:50 AM");
  });

  it("says a load without a driver has missed its pickup window", () => {
    expect(
      statusLine({
        currentRequest: null,
        status: "awaiting_driver",
        stops: [
          createStopFixture(0, {
            appointmentEnd: at(-20),
            appointmentStart: at(-140),
          }),
          createStopFixture(1),
        ],
      })
    ).toBe("No driver yet · pickup at Stop 1 was due 20m ago");
  });

  it("reads a load nobody was asked to drive as one without a driver", () => {
    expect(
      statusLine({
        currentRequest: null,
        status: "draft",
        stops: [createStopFixture(0), createStopFixture(1)],
      })
    ).toBe("No driver yet");
  });

  it("says when a load was delivered against its window", () => {
    expect(
      statusLine({
        status: "completed",
        stops: [
          createStopFixture(0, { arrivedAt: at(-300), departedAt: at(-280) }),
          createStopFixture(1, {
            appointmentEnd: at(0),
            appointmentStart: at(-120),
            arrivedAt: at(-55),
            departedAt: at(-20),
          }),
        ],
      })
    ).toBe("Delivered Nov 25, 7:05 AM · 55m inside the window");
  });
});
