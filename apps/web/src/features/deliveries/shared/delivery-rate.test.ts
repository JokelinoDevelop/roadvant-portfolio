import { describe, expect, it } from "vitest";

import { centsToRateInput, rateInputToCents } from "./delivery-rate";

describe(rateInputToCents, () => {
  it("converts dollars to exact cents, including amounts floats round badly", () => {
    expect(rateInputToCents("19.99")).toBe(1999);
    expect(rateInputToCents("2450.5")).toBe(245_050);
    expect(rateInputToCents(" 2450 ")).toBe(245_000);
  });

  it("treats an empty field as no rate and refuses malformed input", () => {
    expect(rateInputToCents("")).toBeNull();
    expect(() => rateInputToCents("12.345")).toThrow("Invalid money input");
  });
});

describe(centsToRateInput, () => {
  it("round-trips stored cents into the form", () => {
    expect(centsToRateInput(245_050)).toBe("2450.50");
    expect(centsToRateInput(245_000)).toBe("2450");
    expect(centsToRateInput(null)).toBe("");
  });
});
