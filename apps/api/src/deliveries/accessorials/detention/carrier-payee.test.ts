import { describe, expect, it } from "vitest";

import { carrierDetentionRules, carrierPayeeFor } from "./carrier-payee";
import { calculateDetention } from "./detention-calculation";

const at = (hour: number) => new Date(Date.UTC(2026, 10, 10, hour));
const noTerms = { detentionFreeMinutes: null, detentionRateCents: null };
const loadCarrier = { carrierId: "load-carrier", terms: noTerms };

function accepted(
  carrierId: string | null,
  acceptedHour: number,
  endedHour: number | null = null
) {
  return {
    carrierId,
    terms: noTerms,
    acceptedAt: at(acceptedHour),
    endedAt: endedHour === null ? null : at(endedHour),
  };
}

describe(carrierPayeeFor, () => {
  it("owes the carrier whose driver was assigned when the wait started, not the load's later carrier", () => {
    const requests = [accepted("first", 8, 12), accepted("second", 13)];

    expect(carrierPayeeFor(at(10), requests, loadCarrier)?.carrierId).toBe(
      "first"
    );

    expect(carrierPayeeFor(at(14), requests, loadCarrier)?.carrierId).toBe(
      "second"
    );
  });

  it("owes the driver's carrier when the wait was entered with times before the driver accepted", () => {
    const requests = [
      accepted("ended-before", 5, 7),
      accepted("late-accept", 12),
    ];

    expect(carrierPayeeFor(at(10), requests, loadCarrier)?.carrierId).toBe(
      "late-accept"
    );
  });

  it("owes nobody for a wait of the organization's own driver", () => {
    expect(
      carrierPayeeFor(at(10), [accepted(null, 8)], loadCarrier)
    ).toBeNull();
  });

  it("falls back to the load's carrier without a covering assignment", () => {
    expect(
      carrierPayeeFor(at(10), [accepted("ended", 6, 9)], loadCarrier)
    ).toBe(loadCarrier);

    expect(carrierPayeeFor(at(10), [], null)).toBeNull();
  });
});

describe(carrierDetentionRules, () => {
  const customerRules = {
    freeMinutes: 120,
    rateCents: null,
    roundingMinutes: 15,
    currency: "USD",
    source: "organization" as const,
  };

  it("owes a carrier with its own rate even when the customer pays no detention", () => {
    const rules = carrierDetentionRules(customerRules, {
      detentionFreeMinutes: 60,
      detentionRateCents: 6000,
    });

    // 100 minutes waited, 60 free: 30 billable after rounding, at $60/h.
    expect(
      calculateDetention(
        {
          appointmentStart: null,
          arrivedAt: at(10),
          departedAt: new Date(at(10).getTime() + 100 * 60_000),
        },
        rules
      )
    ).toMatchObject({ billableMinutes: 30, amountCents: 3000 });

    expect(rules.source).toBe("carrier");
  });

  it("keeps the customer's free time when the carrier only sets a rate", () => {
    expect(
      carrierDetentionRules(customerRules, {
        detentionFreeMinutes: null,
        detentionRateCents: 5000,
      })
    ).toMatchObject({ freeMinutes: 120, rateCents: 5000, roundingMinutes: 15 });
  });
});
