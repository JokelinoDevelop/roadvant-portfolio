import type { DriverDeliveryDetailResponseDtoOutput } from "@roadvant/api-client";
import { describe, expect, it } from "vitest";

import { nextDeliveryStep } from "./next-delivery-step";

type Detail = DriverDeliveryDetailResponseDtoOutput;
type Stop = Detail["stops"][number];

const stop = (id: string, overrides: Partial<Stop> = {}): Stop => ({
  id,
  position: 0,
  type: "pickup",
  locationName: null,
  street: null,
  city: null,
  region: null,
  postalCode: null,
  country: null,
  timeZone: "UTC",
  appointmentStart: null,
  appointmentEnd: null,
  instructions: null,
  coordinates: null,
  arrivedAt: null,
  departedAt: null,
  arrivalSource: null,
  departureSource: null,
  ...overrides,
});

const detail = (overrides: Partial<Detail> = {}): Detail => ({
  id: "request",
  email: "driver@example.test",
  state: "accepted",
  startedAt: "2026-11-10T08:00:00.000Z",
  delivery: { id: "delivery", loadNumber: "L-1", status: "active" },
  stops: [stop("a"), stop("b")],
  brokerName: "Cedar Ridge",
  carrierName: null,
  truckNumber: null,
  trailerNumber: null,
  rateCents: null,
  expiresAt: null,
  drivingDistanceMeters: null,
  ratePerMileCents: null,
  equipmentType: null,
  trailerLengthFt: null,
  weightLb: null,
  palletCount: null,
  tracking: null,
  ...overrides,
});

const done = "2026-11-10T09:00:00.000Z";

describe(nextDeliveryStep, () => {
  it("asks to start before any stop progress", () => {
    expect(nextDeliveryStep(detail({ startedAt: null }))).toStrictEqual({
      kind: "start",
    });
  });

  it("targets the first stop not yet departed, arriving before departing", () => {
    expect(nextDeliveryStep(detail())).toMatchObject({
      kind: "arrival",
      stop: { id: "a" },
      stopNumber: 1,
    });

    expect(
      nextDeliveryStep(
        detail({
          stops: [
            stop("a", { arrivedAt: done, departedAt: done }),
            stop("b", { arrivedAt: done }),
          ],
        })
      )
    ).toMatchObject({ kind: "departure", stop: { id: "b" }, stopNumber: 2 });
  });

  it("moves on to departure once the server detected the arrival, without a tap", () => {
    expect(
      nextDeliveryStep(
        detail({
          stops: [
            stop("a", { arrivedAt: done, arrivalSource: "detected" }),
            stop("b"),
          ],
        })
      )
    ).toMatchObject({ kind: "departure", stop: { id: "a" }, stopNumber: 1 });

    expect(
      nextDeliveryStep(
        detail({
          stops: [
            stop("a", {
              arrivedAt: done,
              departedAt: done,
              arrivalSource: "detected",
              departureSource: "detected",
            }),
            stop("b"),
          ],
        })
      )
    ).toMatchObject({ kind: "arrival", stop: { id: "b" }, stopNumber: 2 });
  });

  it("offers completion only once every stop has departed", () => {
    expect(
      nextDeliveryStep(
        detail({
          stops: [
            stop("a", { arrivedAt: done, departedAt: done }),
            stop("b", { arrivedAt: done, departedAt: done }),
          ],
        })
      )
    ).toStrictEqual({ kind: "complete" });
  });

  it("offers nothing on a completed delivery or a stop-less plan", () => {
    expect(
      nextDeliveryStep(
        detail({
          delivery: { id: "delivery", loadNumber: "L-1", status: "completed" },
        })
      )
    ).toStrictEqual({ kind: "none" });

    expect(nextDeliveryStep(detail({ stops: [] }))).toStrictEqual({
      kind: "none",
    });
  });
});
