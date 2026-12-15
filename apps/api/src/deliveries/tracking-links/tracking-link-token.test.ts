import { describe, expect, it } from "vitest";

import {
  generateTrackingLinkToken,
  hashTrackingLinkToken,
  isWellFormedTrackingLinkToken,
} from "./tracking-link-token";

describe("tracking link token", () => {
  it("generates distinct, well-formed tokens carrying 256 bits", () => {
    const first = generateTrackingLinkToken();
    const second = generateTrackingLinkToken();

    expect(first).not.toBe(second);
    expect(isWellFormedTrackingLinkToken(first)).toBeTruthy();
    expect(Buffer.from(first, "base64url")).toHaveLength(32);
  });

  it("hashes deterministically without containing the token", () => {
    const token = generateTrackingLinkToken();
    const hash = hashTrackingLinkToken(token);

    expect(hashTrackingLinkToken(token)).toBe(hash);
    expect(hash).toMatch(/^[0-9a-f]{64}$/u);
    expect(hash).not.toContain(token);
    expect(hashTrackingLinkToken(`${token}x`)).not.toBe(hash);
  });

  it.each([
    "",
    "short",
    `${"a".repeat(43)}=`,
    `${"a".repeat(42)}/`,
    "a".repeat(44),
  ])("rejects malformed token %j", (token) => {
    expect(isWellFormedTrackingLinkToken(token)).toBeFalsy();
  });
});
