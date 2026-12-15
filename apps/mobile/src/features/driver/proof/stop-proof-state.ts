import {
  missingProofRequirements,
  proofStopRole,
} from "@roadvant/shared/proof-of-delivery";
import type {
  ProofRequirement,
  ProofStopRole,
} from "@roadvant/shared/proof-of-delivery";

import type { NextDeliveryStep } from "../progress/next-delivery-step";
import type { ProofUpload } from "../tracking/storage/proof-upload-store";
import { parseStoredRecord } from "./proof-record";
import type { ProofRecord } from "./proof-record";

export type ProofUploadCounts = Record<ProofUpload["status"], number>;

export type StopProofState = {
  stopId: string;
  role: ProofStopRole;
  /** Captured files, oldest first, rejected ones included so the driver sees them. */
  files: ProofUpload[];
  record: ProofRecord | null;
  /** Upload status of the record (outcome, receiver, seal, note); null before it is saved. */
  recordStatus: ProofUpload["status"] | null;
  /** What the stop's proof still lacks on this phone; empty when it may depart. */
  missing: ProofRequirement[];
  /** Upload statuses of the files only; the record is reported by `recordStatus`. */
  fileCounts: ProofUploadCounts;
};

const NO_UPLOADS: ProofUploadCounts = {
  pending: 0,
  uploading: 0,
  failed: 0,
  uploaded: 0,
  rejected: 0,
};

/**
 * The proof captured on this phone for one stop. Requirements count queued
 * captures, not server confirmation: the driver may leave without signal and
 * the queue delivers the proof later. Rejected files no longer count.
 */
export function stopProofState(
  uploads: readonly ProofUpload[],
  stopId: string,
  role: ProofStopRole
): StopProofState {
  const stopUploads = uploads.filter((upload) => upload.stopId === stopId);
  const files = stopUploads.filter((upload) => upload.item === "file");
  const recordUpload = stopUploads.find((upload) => upload.item === "record");
  const record = parseStoredRecord(recordUpload?.record ?? null);
  const fileCounts = { ...NO_UPLOADS };

  for (const file of files) {
    fileCounts[file.status] += 1;
  }

  return {
    stopId,
    role,
    files,
    record,
    recordStatus: recordUpload?.status ?? null,
    fileCounts,
    missing: missingProofRequirements(role, {
      hasBolPhoto: files.some(
        (file) => file.fileKind === "bol_photo" && file.status !== "rejected"
      ),
      receiverName: record?.receiverName ?? null,
      outcome: record?.outcome ?? null,
      note: record?.note ?? null,
    }),
  };
}

const RECORD_STATUS_LABELS: Record<ProofUpload["status"], string | null> = {
  pending: "details waiting",
  uploading: "details waiting",
  failed: "details retrying",
  rejected: "details not accepted",
  uploaded: null,
};

/**
 * "2 uploaded · 1 waiting · details retrying": numbers count files, and the
 * record is named only until it reaches the server. Null when nothing has
 * been captured.
 */
export function describeStopUploads({
  fileCounts,
  recordStatus,
}: Pick<StopProofState, "fileCounts" | "recordStatus">) {
  const waiting = fileCounts.pending + fileCounts.uploading;

  const parts = [
    fileCounts.uploaded > 0 ? `${fileCounts.uploaded} uploaded` : null,
    fileCounts.uploading > 0 ? "uploading" : null,
    waiting > fileCounts.uploading
      ? `${waiting - fileCounts.uploading} waiting`
      : null,
    fileCounts.failed > 0 ? `${fileCounts.failed} retrying` : null,
    fileCounts.rejected > 0 ? `${fileCounts.rejected} not accepted` : null,
    recordStatus ? RECORD_STATUS_LABELS[recordStatus] : null,
  ].filter((part) => part !== null);

  if (parts.length === 0) {
    // Only a record, already on the server.
    return recordStatus ? "Details uploaded" : null;
  }

  return parts.join(" · ");
}

/** Proof is captured at a stop before departing it; null at any other step. */
export function departureProof(
  step: NextDeliveryStep,
  stops: readonly { id: string; type: "pickup" | "dropoff" }[],
  uploads: readonly ProofUpload[]
) {
  if (step.kind !== "departure") {
    return null;
  }

  return stopProofState(
    uploads,
    step.stop.id,
    proofStopRole(stops, step.stop.id)
  );
}

/** Items of a delivery that have not reached the server yet. */
export function countWaitingUploads(uploads: readonly ProofUpload[]) {
  return uploads.filter(
    (upload) =>
      upload.status === "pending" ||
      upload.status === "uploading" ||
      upload.status === "failed"
  ).length;
}
