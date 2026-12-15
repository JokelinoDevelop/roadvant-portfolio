import { describe, expect, it } from "vitest";

import {
  describeJourney,
  describeTrackingProgress,
  describeTrackingStage,
} from "./public-tracking-progress";
import type { PublicStop, PublicTracking } from "./public-tracking-progress";

const GENERATED_AT = "2026-11-25T12:00:00.000Z";

function stop(overrides: Partial<PublicStop>): PublicStop {
  return {
    appointmentEnd: null,
    appointmentStart: null,
    arrivedAt: null,
    city: "Joliet",
    departedAt: null,
    region: "Illinois",
    timeZone: "America/Chicago",
    type: "dropoff",
    ...overrides,
  };
}

function tracking(overrides: Partial<PublicTracking>): PublicTracking {
  return {
    contact: { email: null, phone: null },
    etaAt: null,
    generatedAt: GENERATED_AT,
    organizationName: "Cedar Ridge Freight",
    position: null,
    reference: null,
    routeLine: [],
    status: "active",
    stops: [],
    ...overrides,
  };
}

const pickedUp = stop({
  arrivedAt: "2026-11-25T08:00:00.000Z",
  departedAt: "2026-11-25T09:00:00.000Z",
  type: "pickup",
});

describe(describeTrackingProgress, () => {
  it("calls a moving load late once the next stop's window closed before the server answered", () => {
    const dropoff = stop({
      appointmentEnd: "2026-11-25T11:59:00.000Z",
      appointmentStart: "2026-11-25T10:00:00.000Z",
    });

    expect(
      describeTrackingProgress(tracking({ stops: [pickedUp, dropoff] }))
    ).toStrictEqual({
      leg: "on-the-road",
      nextStop: dropoff,
      phase: "late",
      windowEnd: "2026-11-25T11:59:00.000Z",
    });
  });

  it("keeps an active load awaiting pickup until the truck leaves its first stop", () => {
    const pickup = stop({
      appointmentEnd: "2026-11-26T12:00:00.000Z",
      type: "pickup",
    });

    expect(
      describeTrackingProgress(tracking({ stops: [pickup, stop({})] }))
    ).toStrictEqual({ nextStop: pickup, phase: "awaiting-pickup" });
  });

  it("reads a missed pickup window as a late pickup, not a late load on the road", () => {
    const pickup = stop({
      appointmentEnd: "2026-11-25T11:00:00.000Z",
      type: "pickup",
    });

    expect(
      describeTrackingProgress(tracking({ stops: [pickup, stop({})] }))
    ).toMatchObject({ leg: "to-pickup", nextStop: pickup, phase: "late" });
  });

  it("keeps a load on the way while its next window is still open", () => {
    const dropoff = stop({ appointmentEnd: "2026-11-25T12:30:00.000Z" });

    expect(
      describeTrackingProgress(tracking({ stops: [pickedUp, dropoff] })).phase
    ).toBe("on-the-way");
  });

  it("never calls a stop with no window end late", () => {
    const dropoff = stop({ appointmentStart: "2026-11-24T10:00:00.000Z" });

    expect(
      describeTrackingProgress(tracking({ stops: [pickedUp, dropoff] })).phase
    ).toBe("on-the-way");
  });

  it("reports the stop the truck is standing at, flagging a late arrival", () => {
    const atDock = stop({
      appointmentEnd: "2026-11-25T10:00:00.000Z",
      arrivedAt: "2026-11-25T10:30:00.000Z",
    });

    expect(
      describeTrackingProgress(tracking({ stops: [pickedUp, atDock] }))
    ).toStrictEqual({ arrivedLate: true, phase: "at-stop", stop: atDock });
  });

  it("does not call a load that is still being scheduled late, even past its window", () => {
    const pickup = stop({
      appointmentEnd: "2026-11-24T10:00:00.000Z",
      type: "pickup",
    });

    expect(
      describeTrackingProgress(
        tracking({ status: "awaiting_driver", stops: [pickup] })
      )
    ).toStrictEqual({
      nextStop: pickup,
      phase: "planned",
      status: "awaiting_driver",
    });
  });

  it("dates a delivery by the final departure and compares the arrival with its window", () => {
    const delivered = stop({
      appointmentEnd: "2026-11-25T03:00:00.000Z",
      arrivedAt: "2026-11-25T03:20:00.000Z",
      departedAt: "2026-11-25T05:00:00.000Z",
    });

    expect(
      describeTrackingProgress(
        tracking({ status: "completed", stops: [pickedUp, delivered] })
      )
    ).toStrictEqual({
      arrivedLate: true,
      deliveredAt: "2026-11-25T05:00:00.000Z",
      finalStop: delivered,
      phase: "delivered",
    });
  });

  it("makes no on-time claim for a delivery whose arrival was never recorded", () => {
    const delivered = stop({ appointmentEnd: "2026-11-25T03:00:00.000Z" });

    expect(
      describeTrackingProgress(
        tracking({ status: "completed", stops: [pickedUp, delivered] })
      )
    ).toMatchObject({ arrivedLate: null, deliveredAt: null });
  });
});

describe(describeJourney, () => {
  it("counts the shipment as picked up only once every pickup has been left", () => {
    const secondPickup = stop({
      arrivedAt: "2026-11-25T10:00:00.000Z",
      type: "pickup",
    });

    const shipment = tracking({ stops: [pickedUp, secondPickup, stop({})] });

    expect(
      describeJourney(shipment, describeTrackingProgress(shipment))
    ).toStrictEqual({
      delivered: "upcoming",
      onTheRoad: "upcoming",
      pickedUp: "current",
      pickedUpAt: null,
    });
  });

  it("puts the load on the road from the last pickup's departure", () => {
    const shipment = tracking({ stops: [pickedUp, stop({})] });

    expect(
      describeJourney(shipment, describeTrackingProgress(shipment))
    ).toMatchObject({
      onTheRoad: "current",
      pickedUp: "done",
      pickedUpAt: "2026-11-25T09:00:00.000Z",
    });
  });
});

// The production bug this catches: the header, the three steps and the card
// each reading the stage their own way, so a truck standing at the delivery
// stop showed "In transit" and "On the road" beside a card saying "Arrived".
describe(describeTrackingStage, () => {
  const pickup = stop({
    appointmentEnd: "2026-11-25T14:00:00.000Z",
    type: "pickup",
  });

  const atPickup = stop({
    arrivedAt: "2026-11-25T11:00:00.000Z",
    type: "pickup",
  });

  const dropoff = stop({ appointmentEnd: "2026-11-25T18:00:00.000Z" });
  const atDropoff = stop({ arrivedAt: "2026-11-25T11:30:00.000Z" });

  const delivered = stop({
    arrivedAt: "2026-11-25T11:30:00.000Z",
    departedAt: "2026-11-25T11:50:00.000Z",
  });

  it.each([
    [
      "awaiting-pickup",
      "active",
      [pickup, dropoff],
      "current",
      "upcoming",
      "upcoming",
    ],
    [
      "at-pickup",
      "active",
      [atPickup, dropoff],
      "current",
      "upcoming",
      "upcoming",
    ],
    [
      "on-the-road",
      "active",
      [pickedUp, dropoff],
      "done",
      "current",
      "upcoming",
    ],
    ["at-delivery", "active", [pickedUp, atDropoff], "done", "done", "current"],
    ["delivered", "completed", [pickedUp, delivered], "done", "done", "done"],
  ] as const)(
    "reads %s and lights the matching journey step",
    (stage, status, stops, pickedUpStep, onTheRoadStep, deliveredStep) => {
      const shipment = tracking({ status, stops: [...stops] });
      const progress = describeTrackingProgress(shipment);

      expect(describeTrackingStage(progress)).toBe(stage);

      expect(describeJourney(shipment, progress)).toMatchObject({
        delivered: deliveredStep,
        onTheRoad: onTheRoadStep,
        pickedUp: pickedUpStep,
      });
    }
  );

  it("keeps the load awaiting pickup between two pickups", () => {
    const secondPickup = stop({
      appointmentEnd: "2026-11-25T11:00:00.000Z",
      type: "pickup",
    });

    const shipment = tracking({ stops: [pickedUp, secondPickup, dropoff] });
    const progress = describeTrackingProgress(shipment);

    expect(progress).toMatchObject({ leg: "to-pickup", phase: "late" });
    expect(describeTrackingStage(progress)).toBe("awaiting-pickup");
    expect(describeJourney(shipment, progress).pickedUp).toBe("current");
  });
});
