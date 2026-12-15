import { describe, expect, it } from "vitest";

import { redactRequestForLog, redactUrlCredentials } from "./redact-url";

describe(redactUrlCredentials, () => {
  it("hides the public tracking token and keeps the rest of the URL", () => {
    expect(
      redactUrlCredentials("/api/v1/public/tracking/abc_DEF-123?x=1")
    ).toBe("/api/v1/public/tracking/[redacted]?x=1");
  });

  it("hides the token when the path is not lower case", () => {
    expect(redactUrlCredentials("/api/v1/PUBLIC/Tracking/abc_DEF-123")).toBe(
      "/api/v1/PUBLIC/Tracking/[redacted]"
    );
  });

  it("leaves other URLs untouched", () => {
    expect(redactUrlCredentials("/api/v1/deliveries/42")).toBe(
      "/api/v1/deliveries/42"
    );
  });
});

describe(redactRequestForLog, () => {
  it("drops the wildcard params that repeat the token", () => {
    const logged = redactRequestForLog({
      method: "GET",
      params: { path: ["v1", "public", "tracking", "abc_DEF-123"] },
      url: "/api/v1/public/tracking/abc_DEF-123",
    });

    expect(logged).toStrictEqual({
      method: "GET",
      url: "/api/v1/public/tracking/[redacted]",
    });
  });
});
