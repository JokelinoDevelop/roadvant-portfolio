import { ApiError } from "@roadvant/api-client";
import { describe, expect, it } from "vitest";

import { retryFailedQuery as retries } from "./query-client";

describe("query retries", () => {
  it.each([400, 401, 403, 404, 422])(
    "does not retry a %i, which answers the same way again",
    (status) => {
      expect(retries(0, new ApiError("Refused", status))).toBeFalsy();
    }
  );

  it("retries a network or server failure once", () => {
    const outage = new ApiError("Service unavailable", 503);

    expect(retries(0, outage)).toBeTruthy();
    expect(retries(1, outage)).toBeFalsy();
    expect(retries(0, new ApiError("Network unavailable", 0))).toBeTruthy();
  });
});
