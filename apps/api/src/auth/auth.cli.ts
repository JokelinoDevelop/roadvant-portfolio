import { cliDatabase } from "@/core/database/cli-database";

import { createAuth } from "./auth.config";

function rejectEmailDelivery(): Promise<never> {
  return Promise.reject(
    new Error("Auth email delivery requires the running application")
  );
}

// Schema generation and database seeds need the same plugins and types, but
// must not open a queue connection or send OTP/reset emails outside Nest.
export const auth = createAuth({
  database: cliDatabase,
  emails: {
    enqueueOtp: rejectEmailDelivery,
    enqueueResetPassword: rejectEmailDelivery,
    enqueueInvitation: rejectEmailDelivery,
  },
  smsSender: null,
});
