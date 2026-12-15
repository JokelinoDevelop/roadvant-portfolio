import { createHash, createHmac, randomBytes } from "node:crypto";

const TOKEN_BYTES = 32;

/** 32 random bytes as unpadded base64url: always 43 characters. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/u;

/** Creates an unguessable share token (256 bits of entropy). */
export function generateTrackingLinkToken() {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/**
 * A link's token, derived from its id with a server secret. Unguessable
 * without the secret, and the server can work it out again later to hand the
 * dispatcher the link's URL, while the database still holds only the hash.
 */
export function deriveTrackingLinkToken(linkId: string, secret: string) {
  return createHmac("sha256", secret)
    .update(`tracking-link:${linkId}`)
    .digest("base64url");
}

/**
 * Hashes a token for storage and lookup. A fast hash is correct here: the
 * token is already high-entropy, so there is nothing to brute-force.
 */
export function hashTrackingLinkToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Rejects malformed input before it reaches the database. */
export function isWellFormedTrackingLinkToken(token: string) {
  return TOKEN_PATTERN.test(token);
}
