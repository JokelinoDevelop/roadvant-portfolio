import { createZodDto } from "nestjs-zod";
import { z } from "zod";

/**
 * One thing that was wrong with the request, flattened from a Zod issue so the
 * client can put the message back on the field that caused it.
 */
export const apiErrorIssueSchema = z.object({
  message: z.string(),
  /** Dotted path to the offending field (`slug`, `items.0.name`), `""` for whole-body issues. */
  path: z.string(),
});

/**
 * The one shape every failed request answers with, whatever threw.
 *
 * `ApiExceptionFilter` normalizes Nest's exceptions, nestjs-zod's validation
 * failures and anything unhandled into this, and controllers declare it via
 * `@ApiErrors(...)` so it reaches the OpenAPI spec — without that declaration
 * the generated client types every error as `unknown`.
 */
export const apiErrorSchema = z.object({
  /** The status' reason phrase, e.g. `Not Found`. */
  error: z.string(),
  /** Present on validation failures only. */
  issues: z.array(apiErrorIssueSchema).optional(),
  message: z.string(),
  statusCode: z.number(),
});

export class ApiErrorDto extends createZodDto(apiErrorSchema) {}

export type IApiError = z.infer<typeof apiErrorSchema>;

export type IApiErrorIssue = z.infer<typeof apiErrorIssueSchema>;
