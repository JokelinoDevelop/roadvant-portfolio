import { TrackingCollectionError } from "../tracking.exceptions";
import type { CheckInPromptStore } from "./check-in-prompt-store";
import type { ProgressCommandStore } from "./progress-command-store";
import type { ProofUploadStore } from "./proof-upload-store";
import type { ProximityStore } from "./proximity-store";
import type { TrackingStore } from "./tracking-store";
import type { TrackingSyncQueue } from "./tracking-sync-queue";

/** Background delivery recording is native-only; web never bundles the SQLite worker. */
export function trackingStore(): Promise<TrackingStore> {
  return Promise.reject(unavailableOnWeb());
}

export function trackingSyncQueue(): Promise<TrackingSyncQueue> {
  return Promise.reject(unavailableOnWeb());
}

export function progressCommandStore(): Promise<ProgressCommandStore> {
  return Promise.reject(unavailableOnWeb());
}

export function proofUploadStore(): Promise<ProofUploadStore> {
  return Promise.reject(unavailableOnWeb());
}

export function proximityStore(): Promise<ProximityStore> {
  return Promise.reject(unavailableOnWeb());
}

export function checkInPromptStore(): Promise<CheckInPromptStore> {
  return Promise.reject(unavailableOnWeb());
}

function unavailableOnWeb() {
  return new TrackingCollectionError(
    "Delivery recording is unavailable on the web."
  );
}
