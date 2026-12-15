import { describe, expect, it } from "vitest";
import { z } from "zod";

import { getErrorMessages } from "./field-error-messages";

describe("getErrorMessages", () => {
  it("normalizes Standard Schema issue objects", () => {
    const result = z.string().min(5, "At least 5 characters").safeParse("x");

    if (result.success) {
      throw new Error("Expected parsing to fail");
    }

    expect(getErrorMessages(result.error.issues)).toEqual([
      "At least 5 characters",
    ]);
  });

  it("extracts every issue from a ZodError", () => {
    const result = z
      .string()
      .min(5, "At least 5 characters")
      .regex(/[0-9]/u, "Must include a number")
      .safeParse("x");

    if (result.success) {
      throw new Error("Expected parsing to fail");
    }

    expect(getErrorMessages(result.error)).toEqual([
      "At least 5 characters",
      "Must include a number",
    ]);
  });

  it("preserves strings and message-bearing validation errors", () => {
    expect(
      getErrorMessages([["This field is required"], new Error("Already taken")])
    ).toEqual(["This field is required", "Already taken"]);
  });
});
