/**
 * Phone verification ships off in production until an SMS provider is
 * chosen; the API rejects code sends while it is off regardless.
 */
export const isPhoneVerificationEnabled =
  import.meta.env.VITE_PHONE_VERIFICATION_ENABLED === "true";

/**
 * Shows "Continue with Microsoft". Set it only where the API has
 * `MICROSOFT_CLIENT_ID` and `MICROSOFT_CLIENT_SECRET`; without them the
 * button would open a sign-in the API refuses.
 */
export const isMicrosoftSignInEnabled =
  import.meta.env.VITE_MICROSOFT_SIGN_IN_ENABLED === "true";
