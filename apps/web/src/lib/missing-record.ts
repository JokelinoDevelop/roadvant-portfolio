import type { ApiError } from "@roadvant/api-client";
import { z } from "zod";

/** Statuses that say the request itself was wrong: asking again cannot help. */
const CLIENT_ERROR_STATUSES = new Set([400, 401, 403, 404, 422]);

/**
 * True when a detail request failed because the record isn't there for this
 * user: a 404, or a 400 from an id the API rejects as malformed. Those get a
 * "not found" state with a way back; anything else is worth a retry.
 */
export function isMissingRecordError(error: ApiError | null) {
  return error?.status === 404 || error?.status === 400;
}

/** Whether a failed read may succeed when asked again. */
export function isRetryableError(error: ApiError) {
  return !CLIENT_ERROR_STATUSES.has(error.status);
}

/** Whether a route's `:id` could name a record at all; others are "not found" without a request. */
export function isRecordId(value: string) {
  return z.uuid().safeParse(value).success;
}
