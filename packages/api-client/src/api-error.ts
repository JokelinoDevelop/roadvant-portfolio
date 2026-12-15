import type { ApiErrorDto } from "./generated";

/** One field the request got wrong, ready to put back on a form field. */
export type ApiErrorIssue = ApiErrorDto["issues"] extends
  | (infer TIssue)[]
  | undefined
  ? TIssue
  : never;

/**
 * Every failed request, as one real `Error`.
 *
 * The generated client throws whatever the response body parsed to — a plain
 * object, or a bare string when the body isn't JSON — so `instanceof Error` is
 * false and `.message` is a guess. `configureApiClient` installs an interceptor
 * that runs `toApiError` before the throw, which makes that guarantee hold for
 * every query and mutation without a single call site opting in.
 */
export class ApiError extends Error {
  readonly issues: ApiErrorIssue[];
  readonly status: number;

  constructor(message: string, status: number, issues: ApiErrorIssue[] = []) {
    super(message);

    this.name = "ApiError";
    this.issues = issues;
    this.status = status;
  }

  /** True for the statuses whose `issues` are worth showing on a form. */
  get isValidationError() {
    return this.status === 400 && this.issues.length > 0;
  }
}

const UNKNOWN_STATUS = 0;

/**
 * The message a failed request carries when the response said nothing useful.
 * Exported so callers can tell "the API said something generic" from "the API
 * said something specific" without duplicating this string.
 */
export const API_FALLBACK_MESSAGE = "Something went wrong. Please try again.";

/**
 * Normalizes anything thrown on the way out of the client into an `ApiError`.
 *
 * Covers the shapes this API actually produces: the `apiErrorSchema` envelope,
 * Better Auth's `{ code, message }`, a non-JSON body thrown as a string, and a
 * genuine `Error` from a network failure.
 */
export function toApiError(
  cause: unknown,
  status: number = UNKNOWN_STATUS
): ApiError {
  if (cause instanceof ApiError) {
    return cause;
  }

  if (isString(cause)) {
    return new ApiError(cause || API_FALLBACK_MESSAGE, status);
  }

  if (cause instanceof Error) {
    return new ApiError(cause.message || API_FALLBACK_MESSAGE, status);
  }

  if (!isErrorBody(cause)) {
    return new ApiError(API_FALLBACK_MESSAGE, status);
  }

  return new ApiError(
    isString(cause.message) && cause.message
      ? cause.message
      : API_FALLBACK_MESSAGE,
    isNumber(cause.statusCode) ? cause.statusCode : status,
    isApiErrorIssues(cause.issues) ? cause.issues : []
  );
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isNumber(value: unknown): value is number {
  return typeof value === "number";
}

function isErrorBody(value: unknown): value is {
  message?: unknown;
  statusCode?: unknown;
  issues?: unknown;
} {
  return typeof value === "object" && value !== null;
}

function isApiErrorIssues(value: unknown): value is ApiErrorIssue[] {
  return Array.isArray(value) && value.every(isApiErrorIssue);
}

function isApiErrorIssue(value: unknown): value is ApiErrorIssue {
  return (
    typeof value === "object" &&
    value !== null &&
    "message" in value &&
    isString(value.message) &&
    "path" in value &&
    isString(value.path)
  );
}
