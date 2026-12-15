import { describe, expect, it } from "vitest";

import { toInternalPath } from "./to-internal-path";

describe(toInternalPath, () => {
  it("continues to a path on this site", () => {
    expect(toInternalPath("/deliveries?status=open")).toBe(
      "/deliveries?status=open"
    );
  });

  it.each([
    undefined,
    "",
    "https://evil.test/",
    "//evil.test/path",
    "/\\evil.test",
    "mailto:someone@evil.test",
  ])("falls back to the dashboard for %j", (value) => {
    expect(toInternalPath(value)).toBe("/dashboard");
  });
});
