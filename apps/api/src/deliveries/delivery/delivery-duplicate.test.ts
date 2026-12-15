import { describe, expect, it } from "vitest";

import type { Delivery, DeliveryStop } from "@/core/database/schemas";

import {
  duplicateDeliveryValues,
  duplicateStopValues,
} from "./delivery-duplicate";

const lived = new Date("2026-11-01T10:00:00Z");

const source: Delivery = {
  id: "11111111-1111-4111-8111-111111111111",
  organizationId: "22222222-2222-4222-8222-222222222222",
  customerId: "33333333-3333-4333-8333-333333333333",
  loadNumber: "LOAD-1042",
  customerReference: "PO-77",
  carrierReference: "CARRIER-9",
  notes: "Call ahead",
  rateCents: 185_000,
  carrierId: null,
  rosterDriverId: null,
  carrierRateCents: null,
  driverPayCents: null,
  carrierDetentionFreeMinutes: null,
  carrierDetentionRateCents: null,
  truckNumber: null,
  trailerNumber: null,
  equipmentType: "reefer",
  trailerLengthFt: 53,
  weightLb: 40_000,
  palletCount: 22,
  drivingDistanceMeters: 500_000,
  drivingLegDistancesMeters: [500_000],
  drivingDurationSeconds: 20_000,
  drivingDistanceRouteKey: "route-key",
  status: "completed",
  createdBy: "44444444-4444-4444-8444-444444444444",
  completedAt: lived,
  completedBy: "44444444-4444-4444-8444-444444444444",
  cancelledAt: null,
  cancelledBy: null,
  cancelledAssignmentId: null,
  attentionSnoozedUntil: null,
  createdAt: lived,
  updatedAt: lived,
};

function stop(overrides: Partial<DeliveryStop>): DeliveryStop {
  return {
    id: "55555555-5555-4555-8555-555555555555",
    deliveryId: source.id,
    position: 0,
    type: "pickup",
    locationName: "Warehouse",
    street: "1 Dock Rd",
    city: "Atlanta",
    region: "GA",
    postalCode: "30301",
    country: "US",
    timeZone: "America/New_York",
    appointmentStart: lived,
    appointmentEnd: new Date("2026-11-01T11:00:00Z"),
    instructions: "Door 4",
    customerLocationId: null,
    latitude: 33.75,
    longitude: -84.39,
    geocodeStatus: "resolved",
    geoPosition: null,
    arrivalRadiusMeters: null,
    arrivalOutline: null,
    arrivalSource: null,
    departureSource: null,
    arrivalVisitId: null,
    departureVisitId: null,
    arrivalFarFromStopAt: null,
    visitedOutOfOrderAt: null,
    arrivedAt: lived,
    departedAt: lived,
    archivedAt: null,
    createdAt: lived,
    updatedAt: lived,
    ...overrides,
  };
}

describe("duplicate delivery mapping", () => {
  it("copies the customer, references and load details but not lifecycle or routing state", () => {
    expect(
      duplicateDeliveryValues(source, {
        loadNumber: "LOAD-1043",
        createdBy: "66666666-6666-4666-8666-666666666666",
      })
    ).toStrictEqual({
      organizationId: source.organizationId,
      customerId: source.customerId,
      loadNumber: "LOAD-1043",
      customerReference: "PO-77",
      carrierReference: "CARRIER-9",
      notes: "Call ahead",
      rateCents: 185_000,
      equipmentType: "reefer",
      trailerLengthFt: 53,
      weightLb: 40_000,
      palletCount: 22,
      createdBy: "66666666-6666-4666-8666-666666666666",
    });
  });

  it("copies stop places and arrival areas in plan order and leaves appointments and progress empty", () => {
    const stops = duplicateStopValues(
      [
        stop({ id: "drop", position: 3, type: "dropoff", city: "Nashville" }),
        stop({
          id: "pick",
          position: 1,
          geocodeStatus: "resolved",
          arrivalRadiusMeters: 300,
        }),
      ],
      "77777777-7777-4777-8777-777777777777",
      new Set()
    );

    expect(stops).toStrictEqual([
      {
        deliveryId: "77777777-7777-4777-8777-777777777777",
        position: 0,
        type: "pickup",
        locationName: "Warehouse",
        street: "1 Dock Rd",
        city: "Atlanta",
        region: "GA",
        postalCode: "30301",
        country: "US",
        timeZone: "America/New_York",
        instructions: "Door 4",
        customerLocationId: null,
        latitude: 33.75,
        longitude: -84.39,
        geocodeStatus: "resolved",
        arrivalRadiusMeters: 300,
        arrivalOutline: null,
      },
      expect.objectContaining({
        position: 1,
        type: "dropoff",
        city: "Nashville",
      }),
    ]);

    expect(stops[1]).not.toHaveProperty("appointmentStart");
    expect(stops[1]).not.toHaveProperty("arrivedAt");
  });

  it("keeps a stop's customer location only while that location can be picked", () => {
    const activeLocationId = "88888888-8888-4888-8888-888888888888";
    const archivedLocationId = "99999999-9999-4999-8999-999999999999";

    const stops = duplicateStopValues(
      [
        stop({ id: "pick", position: 0, customerLocationId: activeLocationId }),
        stop({
          id: "drop",
          position: 1,
          type: "dropoff",
          customerLocationId: archivedLocationId,
        }),
      ],
      "77777777-7777-4777-8777-777777777777",
      new Set([activeLocationId])
    );

    expect(stops.map((copy) => copy.customerLocationId)).toStrictEqual([
      activeLocationId,
      null,
    ]);
  });
});
