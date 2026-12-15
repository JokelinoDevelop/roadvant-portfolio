import { describe, expect, it } from "vitest";

import { marginCents } from "./carrier-pay";

describe(marginCents, () => {
  it("subtracts the carrier rate from the customer rate", () => {
    expect(marginCents(250_000, 210_000)).toBe(40_000);
  });

  it("is negative when the carrier is paid more than the customer pays", () => {
    expect(marginCents(180_000, 200_000)).toBe(-20_000);
  });

  it("is zero, not unknown, when either rate is zero", () => {
    expect(marginCents(0, 0)).toBe(0);
    expect(marginCents(100_000, 0)).toBe(100_000);
  });

  it.each([
    [null, 200_000],
    [250_000, null],
    [null, null],
  ])("is unknown when a rate is missing (%s, %s)", (rate, carrierRate) => {
    expect(marginCents(rate, carrierRate)).toBeNull();
  });
});
