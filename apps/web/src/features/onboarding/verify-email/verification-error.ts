import type { ApiError } from "@roadvant/api-client";

import { toAuthError } from "@/lib/better-auth/to-auth-error";

/** The error half of a Better Auth email OTP result. */
type EmailOtpError = {
  code?: string | undefined;
  message?: string | undefined;
  status: number;
};

/** What the user can do about each of Better Auth's email OTP failures. */
const MESSAGES_BY_CODE = new Map([
  [
    "INVALID_OTP",
    "That code isn’t right. Check the latest email and try again.",
  ],
  ["OTP_EXPIRED", "That code has expired. Send a new code and enter it here."],
  [
    "TOO_MANY_ATTEMPTS",
    "Too many wrong codes. Send a new code and enter it here.",
  ],
]);

const TOO_MANY_REQUESTS_STATUS = 429;

/** Turns an email OTP failure into an `ApiError` whose message says what to do next. */
export function toVerificationError(
  error: EmailOtpError,
  fallback: string
): ApiError {
  const message =
    error.status === TOO_MANY_REQUESTS_STATUS
      ? "Too many attempts. Wait a minute before trying again."
      : (MESSAGES_BY_CODE.get(error.code ?? "") ?? error.message);

  return toAuthError({ message, status: error.status }, fallback);
}
