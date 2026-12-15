import { getIP } from "better-auth/api";
import { describe, expect, it, vi } from "vitest";

import {
  AUTH_IP_ADDRESS_OPTIONS,
  CLIENT_IP_HEADER,
  forwardClientIp,
} from "./client-ip";

const AUTH_OPTIONS = { advanced: { ipAddress: AUTH_IP_ADDRESS_OPTIONS } };

/** What Better Auth sees as the client after the middleware has run. */
function clientSeenByBetterAuth(
  ip: string | undefined,
  headers: Record<string, string>
) {
  forwardClientIp({ headers, ip }, vi.fn<() => void>());

  return getIP(new Headers(headers), AUTH_OPTIONS);
}

describe("Better Auth's view of the client", () => {
  it("is the address Express resolved, not a forged X-Forwarded-For", () => {
    expect(
      clientSeenByBetterAuth("198.51.100.7", {
        "x-forwarded-for": "203.0.113.99",
      })
    ).toBe("198.51.100.7");
  });

  it("ignores a client-supplied copy of the forwarding header", () => {
    expect(
      clientSeenByBetterAuth("198.51.100.7", {
        [CLIENT_IP_HEADER]: "203.0.113.99",
      })
    ).toBe("198.51.100.7");
  });

  it("drops a client-supplied copy when Express resolved no address", () => {
    expect(
      clientSeenByBetterAuth(undefined, { [CLIENT_IP_HEADER]: "203.0.113.99" })
    ).not.toBe("203.0.113.99");
  });

  it("hands the request on", () => {
    const next = vi.fn<() => void>();

    forwardClientIp({ headers: {}, ip: "198.51.100.7" }, next);

    expect(next).toHaveBeenCalledOnce();
  });
});
