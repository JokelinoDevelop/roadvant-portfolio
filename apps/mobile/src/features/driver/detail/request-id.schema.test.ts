import { describe, expect, it } from "vitest";

import { requestIdSchema } from "./request-id.schema";

describe("external request identifiers", () => {
  it.each([
    undefined,
    "",
    "not-a-uuid",
    ["605e1520-ec74-4ad6-b4f1-e92707975a12"],
    ["a", "b"],
    "605e1520-ec74-4ad6-b4f1-e92707975a12/other",
  ])("rejects malformed deep-link input %j", (value) => {
    expect(requestIdSchema.safeParse(value).success).toBeFalsy();
  });

  it("accepts a single UUID", () => {
    expect(requestIdSchema.parse("605e1520-ec74-4ad6-b4f1-e92707975a12")).toBe(
      "605e1520-ec74-4ad6-b4f1-e92707975a12"
    );
  });
});
