import { describe, expect, it } from "vitest";

import { nextLoadNumber, splitLoadNumber } from "./load-number-sequence";

describe(splitLoadNumber, () => {
  it("reads the trailing digits as the sequence and the rest as its prefix", () => {
    expect(splitLoadNumber("CRF-10533")).toStrictEqual({
      prefix: "CRF-",
      digits: "10533",
    });

    expect(splitLoadNumber("4471")).toStrictEqual({
      prefix: "",
      digits: "4471",
    });

    expect(splitLoadNumber("2026-LD-007")).toStrictEqual({
      prefix: "2026-LD-",
      digits: "007",
    });
  });

  it("has no sequence to continue without trailing digits", () => {
    expect(splitLoadNumber("SPOT-A")).toBeNull();
  });
});

describe(nextLoadNumber, () => {
  it("adds one and keeps the latest number's padding", () => {
    expect(nextLoadNumber("CRF-", 10_533n, 5)).toBe("CRF-10534");
    expect(nextLoadNumber("LD-", 99n, 4)).toBe("LD-0100");
    expect(nextLoadNumber("LD-", 9999n, 4)).toBe("LD-10000");
  });
});
