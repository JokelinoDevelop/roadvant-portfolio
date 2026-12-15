import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 12;

/**
 * A password someone is choosing now. Length is the only rule: required
 * capitals, digits and symbols push people to predictable patterns, and a low
 * ceiling rejects passphrases and what password managers generate. The API
 * still accepts 8 characters, so accounts made under the older rule keep
 * working; signing in never applies this schema.
 */
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(128, "Use at most 128 characters");
