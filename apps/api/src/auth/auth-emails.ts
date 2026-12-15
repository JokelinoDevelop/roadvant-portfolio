import type { AuthEmailQueue } from "./auth-email.queue";

/** The queue methods Better Auth's email callbacks need. */
export type AuthEmails = Pick<
  AuthEmailQueue,
  "enqueueOtp" | "enqueueResetPassword" | "enqueueInvitation"
>;
