/**
 * The published legal documents and their current versions. A version is the
 * document's effective date; the web pages show it and the API only records
 * acceptance of these exact values, so both sides agree on what was accepted.
 * Changing a version asks every user to accept again at their next visit.
 */
export const LEGAL_DOCUMENT_VERSIONS = {
  terms: "2026-11-17",
  privacy: "2026-11-18",
  dpa: "2026-11-17",
} as const;

export type LegalDocument = keyof typeof LEGAL_DOCUMENT_VERSIONS;

/**
 * How long a delivery's recorded route is kept after the delivery closes
 * (completed or cancelled), matching the three-year record-keeping rule for
 * brokers (49 CFR 371.3). The API's retention job, the privacy policy and the
 * driver app's location disclosure all read this value.
 */
export const TRACKING_RETENTION_YEARS = 3;
