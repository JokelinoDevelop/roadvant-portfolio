import { describe, expect, it } from "vitest";
import { z } from "zod";

import { carrierNumber } from "./carrier-fields";

const mcNumber = carrierNumber("MC");

describe("carrier MC/DOT numbers", () => {
  it.each([
    ["123456", "123456"],
    ["MC-123456", "123456"],
    ["mc 123456", "123456"],
    ["MC#012345", "12345"],
    ["USDOT 1234567", "1234567"],
    ["DOT: 12 345 678", "12345678"],
    ["  0042  ", "42"],
  ])("stores %j as %j so duplicates match however typed", (input, stored) => {
    expect(mcNumber.parse(input)).toBe(stored);
  });

  it.each(["", "   ", null])("treats %j as no number", (input) => {
    expect(mcNumber.parse(input)).toBeNull();
  });

  it("leaves the number unchanged on a PATCH that omits it", () => {
    expect(z.strictObject({ mcNumber }).parse({})).toStrictEqual({});
  });

  it.each(["MC", "000", "12a34", "FF-12345", "123456789"])(
    "rejects %j instead of storing a partial number",
    (input) => {
      expect(mcNumber.safeParse(input).success).toBeFalsy();
    }
  );
});
