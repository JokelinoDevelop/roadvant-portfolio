import { Logger } from "@nestjs/common";

import type { SmsSender } from "./sms-sender";

/**
 * Development stand-in for an SMS provider: the code goes to the API log so
 * the flow can be completed locally. Never selected in production.
 */
export function createLoggingSmsSender(
  logger = new Logger("LoggingSmsSender")
): SmsSender {
  return {
    sendVerificationCode: (phoneNumber, code) => {
      logger.log(`Phone verification code for ${phoneNumber}: ${code}`);

      return Promise.resolve();
    },
  };
}
