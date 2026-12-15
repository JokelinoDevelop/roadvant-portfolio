import { describe, expect, it } from "vitest";

import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import {
  buildChangedDeliveryDetailsPatch,
  deliveryDetailsToFormValues,
} from "./edit-details-payload";

const baseline = {
  customerId: "11111111-1111-4111-8111-111111111111",
  loadNumber: "LOAD-1",
  customerReference: "CUSTOMER-8",
  carrierReference: "CARRIER-7",
  notes: "Call at gate",
  rate: "",
  carrierId: "",
  rosterDriverId: "",
  carrierRate: "",
  truckNumber: "",
  trailerNumber: "",
  equipmentType: "" as const,
  palletCount: "",
  trailerLengthFt: "",
  weightLb: "",
};

type FormValues = Parameters<typeof buildChangedDeliveryDetailsPatch>[0];
type Section = Parameters<
  typeof buildChangedDeliveryDetailsPatch
>[2]["section"];

/**
 * A role that may change rates, as most cases here assume, saving from the
 * dialog that shows the changed fields.
 */
function changedPatch(
  values: FormValues,
  base: FormValues,
  section: Section = "load"
) {
  return buildChangedDeliveryDetailsPatch(values, base, {
    canUpdateRates: true,
    section,
  });
}

describe("edit delivery payload", () => {
  it("maps nullable details to empty editable strings", () => {
    expect(
      deliveryDetailsToFormValues(
        createDeliveryFixture({
          carrierReference: null,
          customerReference: null,
          notes: null,
          rateCents: null,
        })
      )
    ).toStrictEqual({
      customerId: "11111111-1111-4111-8111-111111111111",
      loadNumber: "LOAD-1",
      customerReference: "",
      carrierReference: "",
      notes: "",
      rate: "",
      carrierId: "",
      rosterDriverId: "",
      carrierRate: "",
      truckNumber: "",
      trailerNumber: "",
      equipmentType: "",
      palletCount: "",
      trailerLengthFt: "",
      weightLb: "",
    });
  });

  it("sends changed load details as numbers and cleared ones as null", () => {
    const withDetails = {
      ...baseline,
      equipmentType: "reefer" as const,
      palletCount: "26",
      trailerLengthFt: "53",
      weightLb: "33400",
    };

    expect(changedPatch(withDetails, baseline)).toStrictEqual({
      equipmentType: "reefer",
      palletCount: 26,
      trailerLengthFt: 53,
      weightLb: 33_400,
    });

    expect(
      changedPatch(
        { ...withDetails, equipmentType: "", weightLb: " " },
        withDetails
      )
    ).toStrictEqual({ equipmentType: null, weightLb: null });
  });

  it("returns null when no values changed", () => {
    expect(changedPatch(baseline, baseline)).toBeNull();
  });

  it("sends only a changed reference", () => {
    expect(
      changedPatch({ ...baseline, customerReference: "NEW-REF" }, baseline)
    ).toStrictEqual({ customerReference: "NEW-REF" });
  });

  it("sends null when optional references and notes are cleared", () => {
    expect(
      changedPatch(
        { ...baseline, customerReference: "", notes: "   " },
        baseline
      )
    ).toStrictEqual({
      customerReference: null,
      notes: null,
    });
  });

  it("sends the rate in cents, and null when the rate is cleared", () => {
    expect(
      changedPatch({ ...baseline, rate: "19.99" }, baseline)
    ).toStrictEqual({ rateCents: 1999 });

    expect(
      changedPatch({ ...baseline, rate: "" }, { ...baseline, rate: "2450" })
    ).toStrictEqual({ rateCents: null });
  });

  it("sends the shown carrier rate with a carrier change, even unchanged", () => {
    const carrierLoad = {
      ...baseline,
      carrierId: "33333333-3333-4333-8333-333333333333",
      carrierRate: "2000",
    };

    expect(
      changedPatch(
        { ...carrierLoad, carrierId: "55555555-5555-4555-8555-555555555555" },
        carrierLoad,
        "assignment"
      )
    ).toMatchObject({
      carrierId: "55555555-5555-4555-8555-555555555555",
      carrierRateCents: 200_000,
    });
  });

  it("leaves rates out for a role that may not change them", () => {
    expect(
      buildChangedDeliveryDetailsPatch(
        { ...baseline, carrierRate: "", notes: "Gate 4", rate: "" },
        { ...baseline, carrierRate: "2000", rate: "2450" },
        { canUpdateRates: false, section: "load" }
      )
    ).toStrictEqual({ notes: "Gate 4" });
  });

  it("sends the shown truck and trailer with a change of who runs the load, even unchanged", () => {
    const ownDriverLoad = {
      ...baseline,
      rosterDriverId: "44444444-4444-4444-8444-444444444444",
      truckNumber: "T-112",
      trailerNumber: "53-4410",
    };

    // The API would replace unsent numbers with the new driver's.
    expect(
      changedPatch(
        {
          ...ownDriverLoad,
          rosterDriverId: "55555555-5555-4555-8555-555555555555",
        },
        ownDriverLoad,
        "assignment"
      )
    ).toStrictEqual({
      rosterDriverId: "55555555-5555-4555-8555-555555555555",
      truckNumber: "T-112",
      trailerNumber: "53-4410",
    });
  });

  it("sends a removed carrier, carrier rate and equipment numbers as null", () => {
    const assigned = {
      ...baseline,
      carrierId: "33333333-3333-4333-8333-333333333333",
      carrierRate: "1800.50",
      truckNumber: "T-12",
      trailerNumber: "TR-9",
    };

    expect(changedPatch(assigned, baseline, "assignment")).toStrictEqual({
      carrierId: "33333333-3333-4333-8333-333333333333",
      carrierRateCents: 180_050,
      truckNumber: "T-12",
      trailerNumber: "TR-9",
    });

    expect(
      changedPatch(
        {
          ...assigned,
          carrierId: "",
          carrierRate: "",
          truckNumber: " ",
          trailerNumber: "",
        },
        assigned,
        "assignment"
      )
    ).toStrictEqual({
      carrierId: null,
      carrierRateCents: null,
      truckNumber: null,
      trailerNumber: null,
    });
  });

  it("saves from one dialog while a field another dialog owns is over its limit", () => {
    const stored = { ...baseline, notes: "n".repeat(600) };

    expect(
      buildChangedDeliveryDetailsPatch({ ...stored, rate: "2450" }, stored, {
        canUpdateRates: true,
        section: "rates",
      })
    ).toStrictEqual({ rateCents: 245_000 });
  });

  it("trims a changed load number", () => {
    expect(
      changedPatch({ ...baseline, loadNumber: " LOAD-2 " }, baseline)
    ).toStrictEqual({ loadNumber: "LOAD-2" });
  });

  it("omits untouched fields from the patch", () => {
    expect(
      changedPatch({ ...baseline, notes: "Updated note" }, baseline)
    ).toStrictEqual({ notes: "Updated note" });
  });

  it("includes only a changed customer UUID when replacing the customer", () => {
    expect(
      changedPatch(
        { ...baseline, customerId: "22222222-2222-4222-8222-222222222222" },
        baseline
      )
    ).toStrictEqual({ customerId: "22222222-2222-4222-8222-222222222222" });
  });
});
