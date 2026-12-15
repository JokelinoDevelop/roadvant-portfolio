import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import { isAPIError } from "better-auth/api";
import type { APIError } from "better-auth/api";
import type { Response } from "express";
import { ZodSerializationException } from "nestjs-zod";
import { z, ZodError } from "zod";

import type { IApiError } from "../schemas/api-error.schema";

// Zod catch supplies a parsing fallback; this is not promise chaining.
// oxlint-disable promise/prefer-await-to-then unicorn/no-useless-undefined
const exceptionResponseSchema = z.object({
  code: z.string().optional().catch(undefined),
  error: z.string().optional().catch(undefined),
  message: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .catch(undefined),
  errors: z
    .array(
      z.object({
        message: z.string(),
        path: z.array(z.union([z.string(), z.number(), z.symbol()])),
      })
    )
    .optional()
    .catch(undefined),
});
// oxlint-enable promise/prefer-await-to-then unicorn/no-useless-undefined

/**
 * Normalizes every failure into the single `apiErrorSchema` envelope.
 *
 * Left alone, this API answers in three different shapes — Nest's
 * `{ message, error, statusCode }`, nestjs-zod's
 * `{ statusCode, message, errors }` and Better Auth's `{ code, message }` from
 * the session guard — which is why the client had nothing consistent to read.
 * Catching everything (not just `HttpException`) also keeps unhandled errors
 * from leaking their message or stack to the client.
 */
@Catch()
export class ApiExceptionFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(cause: unknown, host: ArgumentsHost) {
    // Non-HTTP contexts (and anything without a response to write) stay with
    // the framework's own handling.
    if (host.getType() !== "http") {
      // oxlint-disable-next-line promise/valid-params promise/prefer-await-to-then
      super.catch(cause, host);

      return;
    }

    const body = toApiError(cause);

    this.log(cause, body.statusCode);

    host
      .switchToHttp()
      .getResponse<Response>()
      .status(body.statusCode)
      .json(body);
  }

  private log(cause: unknown, statusCode: number) {
    // A serialization failure means a handler returned something its
    // `@ZodResponse` schema rejects — a contract drift worth the detail.
    if (cause instanceof ZodSerializationException) {
      const zodError = cause.getZodError();

      if (zodError instanceof ZodError) {
        this.logger.error(`ZodSerializationException: ${zodError.message}`);
      }

      return;
    }

    // Judge by the status we answer with, not by the class that threw: a 4xx is
    // the caller's problem and the response body already says so, whether it
    // came from Nest or from Better Auth. Only server faults earn a stack.
    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(cause);
    }
  }
}

function toApiError(cause: unknown): IApiError {
  if (isAPIError(cause)) {
    return toBetterAuthApiError(cause);
  }

  // Express body-parser throws http-errors before controller validation.
  // Preserve this permanent rejection without exposing the submitted body.
  const oversized = z
    .object({ type: z.literal("entity.too.large"), status: z.literal(413) })
    .safeParse(cause);

  if (oversized.success) {
    return {
      error: toReason(HttpStatus.PAYLOAD_TOO_LARGE),
      message: "Request body is too large",
      statusCode: HttpStatus.PAYLOAD_TOO_LARGE,
    };
  }

  if (!(cause instanceof HttpException)) {
    return {
      error: toReason(HttpStatus.INTERNAL_SERVER_ERROR),
      message: "Internal server error",
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    };
  }

  const response = cause.getResponse();
  const parsed = exceptionResponseSchema.safeParse(response);
  const body = parsed.success ? parsed.data : undefined;

  const statusCode =
    body?.code === "FORBIDDEN" &&
    body.message === "Active organization is required"
      ? HttpStatus.BAD_REQUEST
      : cause.getStatus();

  if (isString(response)) {
    return { error: toReason(statusCode), message: response, statusCode };
  }

  const apiError: IApiError = {
    error: body?.error ?? toReason(statusCode),
    message: Array.isArray(body?.message)
      ? body.message.join(", ")
      : (body?.message ?? cause.message),
    statusCode,
  };

  if (body?.errors) {
    apiError.issues = body.errors.map((issue) => ({
      message: issue.message,
      path: issue.path.map(String).join("."),
    }));
  }

  return apiError;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

/**
 * Anything thrown out of `auth.api.*` — a taken slug, an unknown user, a
 * permission Better Auth refused.
 *
 * These are `APIError`s from better-call, *not* `HttpException`s, so without
 * this branch they fall through to the catch-all above and reach the client as
 * a bare 500 with the actual reason swallowed. The status it already carries is
 * the right one to answer with.
 */
function toBetterAuthApiError(cause: APIError): IApiError {
  const statusCode = isNumber(cause.statusCode)
    ? cause.statusCode
    : HttpStatus.INTERNAL_SERVER_ERROR;

  return {
    error: toReason(statusCode),
    // `APIError` passes its body's message to `Error`, so the two agree; the
    // status phrase only stands in when it was thrown without one.
    message: cause.body?.message ?? cause.message ?? toReason(statusCode),
    statusCode,
  };
}

/**
 * The status' reason phrase (`404` → `Not Found`), for the exceptions built
 * with a custom body and so without an `error` of their own — Better Auth and
 * nestjs-zod both being in play here. Derived from the status rather than the
 * class name so a subclass (`ZodValidationException`) still reports the phrase
 * its status stands for, not its own name.
 */
function toReason(statusCode: number) {
  const name = HttpStatus[statusCode];

  if (!name) {
    return "Error";
  }

  return name.toLowerCase().split("_").map(capitalize).join(" ");
}

function capitalize(word: string) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number";
}
