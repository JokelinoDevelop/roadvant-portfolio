import { describe, expect, it } from "vitest";

import { formatMoney } from "./money";

// The production bug this catches: the same amount reading "$600" on one
// screen and "$600.00" on another, because a second formatter dropped the
// cents of whole amounts.
describe(formatMoney, () => {
  it("keeps the cents of a whole amount", () => {
    expect(formatMoney(60_000, "USD")).toBe("$600.00");
    expect(formatMoney(122_500, "USD")).toBe("$1,225.00");
  });

  it("shows a loss with its sign and cents", () => {
    expect(formatMoney(-4550, "USD")).toBe("-$45.50");
  });
});
