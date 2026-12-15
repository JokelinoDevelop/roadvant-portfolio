export const CANCELLATION_EMAIL_QUEUE = "driver-cancellation-email";

export const CANCELLATION_EMAIL_MAX_ATTEMPTS = 3;

export const CANCELLATION_EMAIL_CLAIM_MS = 5 * 60_000;

export const CANCELLATION_EMAIL_RETRY_MS = 30_000;

export const CANCELLATION_EMAIL_BATCH_SIZE = 100;

export type CancellationEmailOutcome = "sent" | "failed";
