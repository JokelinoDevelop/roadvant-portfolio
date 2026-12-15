import { ApiError, toApiError } from "@roadvant/api-client";
import { describe, expect, it } from "vitest";

describe("API error normalization", () => {
  it("preserves valid server field issues", () => {
    const issues = [{ message: "Required", path: "loadNumber" }];

    const error = toApiError({
      message: "Invalid request",
      statusCode: 400,
      issues,
    });

    expect(error).toBeInstanceOf(ApiError);
    expect(error.message).toBe("Invalid request");
    expect(error.status).toBe(400);
    expect(error.issues).toStrictEqual(issues);
  });

  it.each([
    [null],
    [{ message: "Required", path: null }],
    [{ message: 123, path: "loadNumber" }],
    [{ message: "Required" }],
  ])("rejects malformed issue entries %j", (entry) => {
    const error = toApiError(
      { message: "Invalid request", issues: [entry] },
      400
    );

    expect(error.message).toBe("Invalid request");
    expect(error.status).toBe(400);
    expect(error.issues).toStrictEqual([]);
  });

  it("keeps network failures and already-normalized errors", () => {
    const networkError = toApiError(new Error("Failed to fetch"));
    expect(networkError.message).toBe("Failed to fetch");
    expect(networkError.status).toBe(0);
    expect(toApiError(networkError)).toBe(networkError);
  });
});
