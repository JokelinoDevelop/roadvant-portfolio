const VARIANT_DIGITS = "89ab";

/**
 * A random version 4 UUID.
 *
 * `crypto.randomUUID` exists only on secure pages (https or localhost), so the
 * app opened on a plain http address, such as a LAN or Tailscale IP, would
 * have no way to make keys. `crypto.getRandomValues` exists on every page and
 * is the same source of randomness.
 */
export function randomUuid(): string {
  // Only an insecure page lacks it; the server (Node) always has it.
  if (globalThis.isSecureContext !== false) {
    return crypto.randomUUID();
  }

  const bytes = crypto.getRandomValues(new Uint8Array(16));

  const digits = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");

  // RFC 9562: the version digit is 4 and the variant digit is 8, 9, a or b.
  const variant = VARIANT_DIGITS[(bytes[8] ?? 0) % 4];

  return [
    digits.slice(0, 8),
    digits.slice(8, 12),
    `4${digits.slice(13, 16)}`,
    `${variant}${digits.slice(17, 20)}`,
    digits.slice(20, 32),
  ].join("-");
}
