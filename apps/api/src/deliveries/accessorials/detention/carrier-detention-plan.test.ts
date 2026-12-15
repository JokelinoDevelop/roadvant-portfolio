import { describe, expect, it } from "vitest";

import { mirrorCustomerDetention } from "./carrier-detention-plan";

const receivable = {
  minutes: 180,
  amountCents: 22_500,
  rateCents: 7500,
  freeMinutes: 120,
  roundingMinutes: 15,
  ruleSource: "customer" as const,
  currency: "USD",
  waitStartedAt: new Date("2026-11-10T14:00:00Z"),
  waitEndedAt: new Date("2026-11-10T19:00:00Z"),
};

describe(mirrorCustomerDetention, () => {
  it("owes a carrier without terms exactly what the customer was charged", () => {
    expect(mirrorCustomerDetention(receivable)).toStrictEqual(receivable);
  });

  it("mirrors an adjusted amount rather than recalculating it", () => {
    expect(
      mirrorCustomerDetention({ ...receivable, minutes: 60, amountCents: 7500 })
    ).toMatchObject({ minutes: 60, amountCents: 7500 });
  });

  it("owes nothing when the customer's charge was adjusted to zero", () => {
    expect(
      mirrorCustomerDetention({ ...receivable, minutes: 0, amountCents: 0 })
    ).toBeNull();
  });
});
