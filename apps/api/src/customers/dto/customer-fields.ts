import { z } from "zod";

/**
 * Trimmed text where blank clears the field (null) and undefined leaves a
 * PATCH field unchanged. `overwrite` keeps the field optional in the inferred
 * type, which a trailing transform would not.
 */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .overwrite((value) => (value === "" ? null : value))
    .optional();

/** Required trimmed text that cannot be blank. */
export const requiredText = (max: number) => z.string().trim().min(1).max(max);
