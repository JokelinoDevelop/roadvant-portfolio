/**
 * Profile picture rules shared by the API, the broker app and the driver app.
 * Clients crop the chosen image to a square and re-encode it before upload,
 * so the API only ever stores small JPEGs.
 */

export const PROFILE_PICTURE_CONTENT_TYPE = "image/jpeg";

/** The width and height clients resize the square crop to. */
export const PROFILE_PICTURE_SIZE_PX = 512;

export const MAX_PROFILE_PICTURE_BYTES = 2 * 1024 * 1024;
