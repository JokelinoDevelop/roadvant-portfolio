import { describe, expect, it } from "vitest";

import {
  createDeliveryDefaultValues,
  createPlannedStop,
} from "./create-delivery-form.options";
import type {
  CreateDeliveryValues,
  PlannedStop,
} from "./create-delivery-form.options";
import { deliveryReadiness } from "./create-delivery-readiness";

const placed: Partial<PlannedStop> = {
  locationName: "Peachtree Packaging",
  street: "1840 South Fulton Industrial Pkwy",
  city: "Atlanta",
  country: "United States",
  timeZone: "America/New_York",
  appointmentStart: "2026-11-23T07:00",
  appointmentEnd: "2026-11-23T09:00",
};

function values(fields: Partial<CreateDeliveryValues>): CreateDeliveryValues {
  return { ...createDeliveryDefaultValues("UTC", "CRF-1"), ...fields };
}

describe(deliveryReadiness, () => {
  it("is ready with a customer and both stops placed and scheduled, with nobody assigned yet", () => {
    const readiness = deliveryReadiness(
      values({
        customerId: "8d5f0c38-6f5f-4b8f-9c0e-0e6d9a2d1a11",
        stops: [
          { ...createPlannedStop("pickup", "UTC"), ...placed },
          { ...createPlannedStop("dropoff", "UTC"), ...placed },
        ],
      })
    );

    expect(readiness).toStrictEqual({
      customer: true,
      stopGaps: [null, null],
      ready: true,
    });
  });

  it("says which stop still needs its place and its time, and that the customer is missing", () => {
    const readiness = deliveryReadiness(
      values({
        stops: [
          { ...createPlannedStop("pickup", "UTC"), ...placed },
          createPlannedStop("dropoff", "UTC"),
        ],
      })
    );

    expect(readiness).toStrictEqual({
      customer: false,
      stopGaps: [null, { place: true, appointment: true }],
      ready: false,
    });
  });

  it("treats a place without a street as not placed, since a driver request needs the address", () => {
    const readiness = deliveryReadiness(
      values({
        customerId: "8d5f0c38-6f5f-4b8f-9c0e-0e6d9a2d1a11",
        stops: [
          { ...createPlannedStop("pickup", "UTC"), ...placed },
          { ...createPlannedStop("dropoff", "UTC"), ...placed, street: "" },
        ],
      })
    );

    expect(readiness.ready).toBeFalsy();

    expect(readiness.stopGaps).toStrictEqual([
      null,
      { place: true, appointment: false },
    ]);
  });
});
