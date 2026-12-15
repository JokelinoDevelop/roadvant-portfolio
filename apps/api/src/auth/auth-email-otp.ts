import { emailOTP } from "better-auth/plugins";

import type { AuthEmails } from "./auth-emails";

/** One-time email codes for sign-in, verification and password reset, queued. */
export function createEmailOtpPlugin(emails: AuthEmails) {
  return emailOTP({
    async sendVerificationOTP({ email, otp, type }) {
      let purpose: typeof type = "sign-in";

      switch (type) {
        case "sign-in": {
          purpose = "sign-in";
          break;
        }

        case "email-verification": {
          purpose = "email-verification";
          break;
        }

        default: {
          purpose = "forget-password";
          break;
        }
      }

      try {
        await emails.enqueueOtp(email, otp, purpose, type);
      } catch {
        throw new Error("Auth email enqueue failed");
      }
    },
  });
}
