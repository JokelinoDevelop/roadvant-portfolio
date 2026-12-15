import { describe, expect, it } from "vitest";

import { deliveryStage, deliveryTimeState } from "./delivery-stage";

type NextStop = Parameters<typeof deliveryStage>[0]["nextStop"];

function nextStop(
  type: "pickup" | "dropoff",
  arrivedAt: string | null
): NextStop {
  return {
    appointmentEnd: null,
    appointmentStart: null,
    arrivedAt,
    departedAt: null,
    id: "stop-1",
    locationName: null,
    position: 1,
    timeZone: "UTC",
    type,
  };
}

describe(deliveryStage, () => {
  it("is at pickup only while the driver is on site at a pickup", () => {
    expect(
      deliveryStage({
        nextStop: nextStop("pickup", "2026-11-25T08:00:00.000Z"),
        status: "active",
        stopProgress: { completed: 0, total: 2 },
      })
    ).toBe("at_pickup");

    // On site at the drop-off is still the trip, not the pickup.
    expect(
      deliveryStage({
        nextStop: nextStop("dropoff", "2026-11-25T08:00:00.000Z"),
        status: "active",
        stopProgress: { completed: 1, total: 2 },
      })
    ).toBe("in_transit");
  });

  it("is dispatched until the first stop is departed", () => {
    expect(
      deliveryStage({
        nextStop: nextStop("pickup", null),
        status: "active",
        stopProgress: { completed: 0, total: 2 },
      })
    ).toBe("dispatched");

    // Heading to a second pickup after leaving the first.
    expect(
      deliveryStage({
        nextStop: nextStop("pickup", null),
        status: "active",
        stopProgress: { completed: 1, total: 3 },
      })
    ).toBe("in_transit");
  });

  it("is booked while still being planned, and has no stage once cancelled", () => {
    const stage = (status: "draft" | "cancelled") =>
      deliveryStage({
        nextStop: nextStop("pickup", null),
        status,
        stopProgress: { completed: 0, total: 2 },
      });

    expect(stage("draft")).toBe("booked");
    expect(stage("cancelled")).toBeNull();
  });
});

describe(deliveryTimeState, () => {
  it("lets a closed window outrank a missing driver", () => {
    expect(
      deliveryTimeState({
        attentionReasons: [
          { kind: "no_driver", minutesUntilPickup: -20 },
          { kind: "late", minutesLate: 20 },
        ],
      })
    ).toBe("late");
  });

  it("keeps reasons that are not about time on time", () => {
    expect(
      deliveryTimeState({
        attentionReasons: [{ kind: "unread_messages" }],
      })
    ).toBe("on-time");
  });
});
