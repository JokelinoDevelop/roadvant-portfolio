import { createHash } from "node:crypto";

import { parseCookies, SECURE_COOKIE_PREFIX } from "better-auth/cookies";
import { constantTimeEqual, makeSignature } from "better-auth/crypto";

const SESSION_COOKIE = "better-auth.session_token";

/** A base64 HMAC-SHA256, the signature Better Auth appends to the token. */
const SIGNATURE_LENGTH = 44;

/** The parts of an Express request the tracker reads. */
type TrackedRequest = {
  headers: { cookie?: string };
  ip?: string;
};

/**
 * Who a request counts against. A signed-in caller is tracked by their
 * session, so people sharing one address (an office, or the web server
 * rendering pages for everyone) each get their own allowance; anyone else by
 * address. Only a cookie Better Auth signed counts: an invented one would
 * otherwise buy a fresh allowance on every request.
 */
export async function getThrottlerTracker(
  request: TrackedRequest,
  secret: string
): Promise<string> {
  const token = await readSignedSessionToken(request.headers.cookie, secret);

  if (token) {
    return `session:${createHash("sha256").update(token).digest("hex")}`;
  }

  return `ip:${request.ip ?? "unknown"}`;
}

/**
 * The session token from the request's cookie, when Better Auth signed it
 * with this secret. Says nothing about whether the session is still live:
 * that costs a database read, and a revoked session's token is still one
 * sign-in's worth of allowance, never a free one.
 */
export async function readSignedSessionToken(
  cookieHeader: string | undefined,
  secret: string
): Promise<string | undefined> {
  if (!cookieHeader) {
    return undefined;
  }

  const cookies = parseCookies(cookieHeader);

  const signed =
    cookies.get(`${SECURE_COOKIE_PREFIX}${SESSION_COOKIE}`) ??
    cookies.get(SESSION_COOKIE);

  if (!signed) {
    return undefined;
  }

  const separator = signed.lastIndexOf(".");

  if (separator < 1) {
    return undefined;
  }

  const token = signed.slice(0, separator);
  const signature = signed.slice(separator + 1);

  if (signature.length !== SIGNATURE_LENGTH) {
    return undefined;
  }

  const expected = await makeSignature(token, secret);

  return constantTimeEqual(expected, signature) ? token : undefined;
}
