/**
 * Build-time configuration for the driver app. Expo inlines `EXPO_PUBLIC_*`
 * values only for literal `process.env.EXPO_PUBLIC_*` reads, so every variable
 * is read here, by name, once.
 */

/** Origin of the Roadvant API, serving both the SDK and Better Auth. */
export const apiUrl = process.env.EXPO_PUBLIC_API_URL;

/** Origin of the Roadvant web app, which publishes the legal documents. */
export const webUrl = process.env.EXPO_PUBLIC_WEB_URL;

/**
 * Phone verification ships off in production until an SMS provider is
 * chosen; the API rejects code sends while it is off regardless.
 */
export const isPhoneVerificationEnabled =
  process.env.EXPO_PUBLIC_PHONE_VERIFICATION_ENABLED === "true";
