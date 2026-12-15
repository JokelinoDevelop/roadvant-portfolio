import { describe, expect, it } from "vitest";

import {
  createDeliveryDefaultValues,
  createPlannedStop,
} from "./create-delivery-form.options";
import type { CreateDeliveryValues } from "./create-delivery-form.options";
import { createDeliveryPayload } from "./create-delivery-payload";

const customerId = "8d5f0c38-6f5f-4b8f-9c0e-0e6d9a2d1a11";
const driverId = "1d6c3a0a-0c39-4c1b-8f5a-6f2b1e0e8d22";

function values(fields: Partial<CreateDeliveryValues>): CreateDeliveryValues {
  return {
    ...createDeliveryDefaultValues("America/Chicago", "CRF-1"),
    customerId,
    ...fields,
  };
}

const joliet = {
  ...createPlannedStop("dropoff", "America/Chicago"),
  locationName: "Lakeshore Paper",
  street: "720 Logistics Drive",
  city: "Joliet",
  country: "United States",
  appointmentStart: "2026-11-23T18:00",
  appointmentEnd: "2026-11-23T20:00",
  latitude: 41.5,
  longitude: -88.1,
};

describe(createDeliveryPayload, () => {
  it("leaves out untouched stops and sends appointments as instants in the stop's zone", () => {
    const payload = createDeliveryPayload(
      values({
        stops: [createPlannedStop("pickup", "America/Chicago"), joliet],
      }),
      true
    );

    expect(payload.stops).toHaveLength(1);

    expect(payload.stops?.[0]).toMatchObject({
      type: "dropoff",
      city: "Joliet",
      appointmentStart: "2026-11-24T00:00:00Z",
      appointmentEnd: "2026-11-24T02:00:00Z",
    });
  });

  it("sends only the own driver's fields for an own load, and no rates without the permission", () => {
    const payload = createDeliveryPayload(
      values({
        assignee: "own",
        rosterDriverId: driverId,
        carrierId: "5b0b7a7e-1a3f-4bfa-9b7e-3e1c1b0e7c33",
        carrierReference: "PRO-1",
        rate: "2450",
      }),
      false
    );

    expect(payload).toMatchObject({
      rosterDriverId: driverId,
      carrierId: null,
      carrierReference: null,
    });

    expect(payload).not.toHaveProperty("rateCents");
  });

  it("sends blank text as nothing, so an empty PO is not stored as spaces", () => {
    expect(
      createDeliveryPayload(values({ rate: "", customerReference: "  " }), true)
    ).toMatchObject({
      rateCents: null,
      customerReference: null,
    });
  });
});
