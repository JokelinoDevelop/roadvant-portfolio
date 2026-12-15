import type { AppSession } from "@/auth/auth.config";

/** The signed-in driver's email once they proved it is theirs; null before. */
export function verifiedEmail(session: AppSession) {
  return session.user.emailVerified ? session.user.email : null;
}
