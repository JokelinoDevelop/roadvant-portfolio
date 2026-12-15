import { TRACKING_RETENTION_YEARS } from "@roadvant/shared/legal-documents";

/**
 * The prominent location disclosure (Google Play's rule): shown before the
 * system location prompt and repeated in Account, so the driver reads the same
 * words in both places. It matches the privacy policy and the purpose strings
 * in `app.json`.
 */
export const LOCATION_DISCLOSURE = {
  title: "Roadvant uses your location",
  collection:
    "Roadvant collects your location, including in the background when the app is closed or not in use, only while a delivery you started is recording, more often near a stop to time your arrival. On a day with a pickup, your phone also checks when you get near it so Roadvant can offer to start; nothing is sent until you do. Opening “Near me” also reads it once, rounded to about 1 km, to find nearby requests.",
  audience:
    "Your broker sees where the load is, and so do the customers they share a tracking link with.",
  retention: `Location history is kept with the delivery record for ${TRACKING_RETENTION_YEARS} years after the delivery closes.`,
};

export const LOCATION_DISCLOSURE_MESSAGE = [
  LOCATION_DISCLOSURE.collection,
  LOCATION_DISCLOSURE.audience,
  LOCATION_DISCLOSURE.retention,
].join(" ");
