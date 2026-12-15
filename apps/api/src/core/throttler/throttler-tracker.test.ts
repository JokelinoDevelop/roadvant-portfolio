import { makeSignature } from "better-auth/crypto";
import { describe, expect, it } from "vitest";

import {
  getThrottlerTracker,
  readSignedSessionToken,
} from "./throttler-tracker";

const SECRET = "test-secret-at-least-32-characters-long";

/** The `Cookie` header a browser sends back after Better Auth signs a session. */
async function sessionCookie(
  token: string,
  { name = "better-auth.session_token", secret = SECRET } = {}
) {
  const signature = await makeSignature(token, secret);

  return `${name}=${encodeURIComponent(`${token}.${signature}`)}`;
}

describe(getThrottlerTracker, () => {
  it("tracks two signed-in callers behind one address separately", async () => {
    const first = await getThrottlerTracker(
      { headers: { cookie: await sessionCookie("token-a") }, ip: "10.0.0.5" },
      SECRET
    );

    const second = await getThrottlerTracker(
      { headers: { cookie: await sessionCookie("token-b") }, ip: "10.0.0.5" },
      SECRET
    );

    expect(first).toMatch(/^session:/u);
    expect(second).toMatch(/^session:/u);
    expect(first).not.toBe(second);
  });

  it("keeps the session token itself out of the tracker", async () => {
    const tracker = await getThrottlerTracker(
      {
        headers: { cookie: await sessionCookie("secret-token") },
        ip: "1.2.3.4",
      },
      SECRET
    );

    expect(tracker).not.toContain("secret-token");
  });

  it("falls back to the address when a cookie was signed with another secret", async () => {
    const cookie = await sessionCookie("forged", {
      secret: "another-secret-at-least-32-characters",
    });

    await expect(
      getThrottlerTracker({ headers: { cookie }, ip: "1.2.3.4" }, SECRET)
    ).resolves.toBe("ip:1.2.3.4");
  });

  it("falls back to the address without a session cookie", async () => {
    await expect(
      getThrottlerTracker({ headers: {}, ip: "1.2.3.4" }, SECRET)
    ).resolves.toBe("ip:1.2.3.4");
  });
});

describe(readSignedSessionToken, () => {
  it("reads the production cookie name", async () => {
    const cookie = await sessionCookie("token-a", {
      name: "__Secure-better-auth.session_token",
    });

    await expect(readSignedSessionToken(cookie, SECRET)).resolves.toBe(
      "token-a"
    );
  });

  it("finds the session among other cookies", async () => {
    const cookie = `theme=dark; ${await sessionCookie("token-a")}; other=1`;

    await expect(readSignedSessionToken(cookie, SECRET)).resolves.toBe(
      "token-a"
    );
  });

  it("refuses a token whose signature was swapped for another token's", async () => {
    const signature = await makeSignature("token-a", SECRET);
    const cookie = `better-auth.session_token=${encodeURIComponent(`token-b.${signature}`)}`;

    await expect(
      readSignedSessionToken(cookie, SECRET)
    ).resolves.toBeUndefined();
  });

  it.each([
    ["an unsigned token", "better-auth.session_token=token-a"],
    ["a truncated signature", "better-auth.session_token=token-a.abc%3D"],
    ["an empty value", "better-auth.session_token="],
  ])("refuses %s", async (_case, cookie) => {
    await expect(
      readSignedSessionToken(cookie, SECRET)
    ).resolves.toBeUndefined();
  });
});
