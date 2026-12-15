import { APIError, getSessionFromCtx } from "better-auth/api";
import { phoneNumber } from "better-auth/plugins";

import type { SmsSender } from "./sms/sms-sender";

const PHONE_OTP_LENGTH = 6;
const PHONE_OTP_EXPIRES_IN_SECONDS = 5 * 60;
const PHONE_OTP_ALLOWED_ATTEMPTS = 3;
/** E.164: a plus sign, then 8 to 15 digits with no leading zero. */
const E164_PHONE_NUMBER = /^\+[1-9]\d{7,14}$/u;

const PHONE_VERIFICATION_PATHS = new Set([
  "/phone-number/send-otp",
  "/phone-number/verify",
]);

/**
 * Verified phone numbers as contact details. `null` turns verification off:
 * the before hook rejects sends.
 */
export function createPhoneNumberPlugin(smsSender: SmsSender | null) {
  return phoneNumber({
    allowedAttempts: PHONE_OTP_ALLOWED_ATTEMPTS,
    expiresIn: PHONE_OTP_EXPIRES_IN_SECONDS,
    otpLength: PHONE_OTP_LENGTH,
    phoneNumberValidator: (value) => E164_PHONE_NUMBER.test(value),
    sendOTP: async ({ phoneNumber: recipient, code }) => {
      // The before hook rejects sends while verification is off.
      await smsSender?.sendVerificationCode(recipient, code);
    },
  });
}

/**
 * Phone verification is only for a signed-in user adding or changing their
 * own number: sends need a session and a configured sender, and verification
 * must update that session's user. Without this, `verify` would sign anyone in
 * by phone and `send-otp` would text arbitrary numbers. Other paths pass.
 */
export async function assertPhoneVerificationAllowed(
  ctx: Parameters<typeof getSessionFromCtx>[0],
  smsSender: SmsSender | null
) {
  if (!PHONE_VERIFICATION_PATHS.has(ctx.path)) {
    return;
  }

  if (!smsSender) {
    throw new APIError("SERVICE_UNAVAILABLE", {
      message: "Phone verification is not available.",
    });
  }

  const session = await getSessionFromCtx(ctx);

  if (!session) {
    throw new APIError("UNAUTHORIZED");
  }

  if (
    ctx.path === "/phone-number/verify" &&
    ctx.body?.updatePhoneNumber !== true
  ) {
    throw new APIError("BAD_REQUEST", {
      message: "Verification must update the signed-in user's phone number.",
    });
  }
}
