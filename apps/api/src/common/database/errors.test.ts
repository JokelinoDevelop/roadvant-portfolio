import { describe, expect, it } from "vitest";

import { isUniqueViolation } from "./errors";

describe("database unique constraint errors", () => {
  it("recognizes direct and wrapped PostgreSQL unique errors", () => {
    const error = { code: "23505", constraint: "example_uidx" };

    expect(isUniqueViolation(error, "example_uidx")).toBeTruthy();
    expect(isUniqueViolation({ cause: error }, "example_uidx")).toBeTruthy();
  });

  it("ignores other constraints, codes, and non-error values", () => {
    expect(
      isUniqueViolation(
        { code: "23505", constraint: "another_uidx" },
        "example_uidx"
      )
    ).toBeFalsy();

    expect(
      isUniqueViolation(
        { code: "23503", constraint: "example_uidx" },
        "example_uidx"
      )
    ).toBeFalsy();

    expect(isUniqueViolation(null, "example_uidx")).toBeFalsy();
  });
});
