import { z } from "zod";

/**
 * A `Date`-backed column as the API exposes it.
 *
 * The handler returns the raw `Date` it got from the database; the global
 * `ZodSerializerInterceptor` parses the response through this schema and the
 * transform encodes it to ISO-8601. `@ZodResponse` documents responses from a
 * schema's *output* side, so the OpenAPI spec (and the generated client) see
 * `string, format: date-time` — no hand-written mapper in between.
 *
 * The trailing `.pipe` is required: a bare `.transform` has no describable
 * output type and makes OpenAPI generation fail.
 */
export const isoDateTimeSchema = z
  .date()
  .transform((date) => date.toISOString())
  .pipe(z.iso.datetime());
