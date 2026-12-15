// @vitest-environment node
import { describe, expect, it } from "vitest";

import { parseAmountToCents, parseStoredLumperCharge } from "./lumper-charge";

describe(parseAmountToCents, () => {
  it("reads whole and decimal amounts, with a dot or comma decimal mark", () => {
    expect(parseAmountToCents("185")).toBe(18_500);
    expect(parseAmountToCents(" 185.5 ")).toBe(18_550);
    expect(parseAmountToCents("185,05")).toBe(18_505);
    expect(parseAmountToCents("0.01")).toBe(1);
  });

  it("rejects zero, more than two decimals, separators and amounts over the limit", () => {
    expect(
      ["0", "0.00", "18.555", "1,250.00", "-5", "", "10000.01"].map(
        parseAmountToCents
      )
    ).toStrictEqual([null, null, null, null, null, null, null]);

    expect(parseAmountToCents("10000")).toBe(1_000_000);
  });
});

describe(parseStoredLumperCharge, () => {
  it("returns null for a missing or corrupted queued charge", () => {
    expect(
      parseStoredLumperCharge('{"amountCents":1200,"paymentNote":null}')
    ).toStrictEqual({ amountCents: 1200, paymentNote: null });

    expect(parseStoredLumperCharge(null)).toBeNull();
    expect(parseStoredLumperCharge("{not json")).toBeNull();
    expect(parseStoredLumperCharge('{"amountCents":0}')).toBeNull();
  });
});
