import { describe, expect, it } from "vitest";

import { normalizeStopPlanItem } from "./stop-plan-normalizer";

describe("stop plan normalization", () => {
  it("maps omitted and explicit null fields to the same database values", () => {
    const omitted = normalizeStopPlanItem({ type: "pickup" });

    const explicitNulls = normalizeStopPlanItem({
      type: "pickup",
      locationName: null,
      street: null,
      city: null,
      region: null,
      postalCode: null,
      country: null,
      appointmentStart: null,
      appointmentEnd: null,
      instructions: null,
      customerLocationId: null,
    });

    expect(omitted).toStrictEqual(explicitNulls);

    expect(omitted).toMatchObject({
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
      customerLocationId: null,
    });
  });

  it("converts equivalent appointment offsets to the same instant", () => {
    const utc = normalizeStopPlanItem({
      type: "pickup",
      appointmentStart: "2026-09-24T09:00:00.000Z",
    });

    const offset = normalizeStopPlanItem({
      type: "pickup",
      appointmentStart: "2026-09-24T09:00:00Z",
    });

    expect(offset.appointmentStart?.toISOString()).toBe(
      utc.appointmentStart?.toISOString()
    );
  });
});
