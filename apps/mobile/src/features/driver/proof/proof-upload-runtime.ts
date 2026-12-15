import { logger } from "@/lib/logger";

import type { ProofUploadStore } from "../tracking/storage/proof-upload-store";
import { proofUploadStore } from "../tracking/storage/tracking-database";
import { proofTransport } from "./proof-transport";
import { drainProofUploads } from "./proof-upload-runner";

/** Finished items stay visible for a week, then leave the phone. */
const FINISHED_RETENTION_MS = 7 * 24 * 60 * 60_000;

/** Never wake sooner than this for a retry that is already due. */
const MIN_RETRY_WAIT_MS = 1000;

let draining: Promise<void> | null = null;
let requestedAccountId: string | null = null;
let preparedStore = false;
let retryTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Upload everything due for `accountId` now, then wake for the next retry
 * while the app stays open. Single-flight: a call during a run queues one
 * more pass instead of a parallel drain. Never throws; failures stay queued.
 */
export function syncProofUploads(accountId: string) {
  requestedAccountId = accountId;

  draining ??= runDrain();

  return draining;
}

async function runDrain() {
  try {
    await drainRequested();
  } finally {
    draining = null;
  }
}

/** Stop waking for another account's retries, e.g. after sign-out. */
export function cancelProofUploadRetry() {
  clearTimeout(retryTimer);
}

async function drainRequested() {
  try {
    const store = await proofUploadStore();
    prepareOnce(store);

    await drainEachRequest(store);
  } catch (error) {
    // Network failures are recorded per item; anything here is a local defect.
    logger.error("Proof upload sync failed", error);
  }
}

/** Drain for each account requested, including requests made mid-run. */
async function drainEachRequest(store: ProofUploadStore): Promise<void> {
  const accountId = takeRequest();

  if (!accountId) {
    return;
  }

  await drainProofUploads(store, proofTransport, accountId);
  scheduleRetry(store, accountId);
  await drainEachRequest(store);
}

function takeRequest() {
  const accountId = requestedAccountId;
  requestedAccountId = null;

  return accountId;
}

/** First run in this JS runtime: no attempt can be in flight yet. */
function prepareOnce(store: ProofUploadStore) {
  if (preparedStore) {
    return;
  }

  const now = Date.now();
  store.releaseInterrupted(now);
  store.pruneFinished(now - FINISHED_RETENTION_MS);
  preparedStore = true;
}

function scheduleRetry(store: ProofUploadStore, accountId: string) {
  clearTimeout(retryTimer);
  const nextAttemptAt = store.nextAttemptAt(accountId);

  if (nextAttemptAt === null) {
    return;
  }

  retryTimer = setTimeout(
    () => {
      void syncProofUploads(accountId);
    },
    Math.max(nextAttemptAt - Date.now(), MIN_RETRY_WAIT_MS)
  );
}
