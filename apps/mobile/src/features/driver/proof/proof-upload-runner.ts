import { ApiError } from "@roadvant/api-client";
import type { ProofFileKind } from "@roadvant/shared/proof-of-delivery";

import { logger } from "@/lib/logger";

import type {
  ProofUpload,
  ProofUploadStore,
} from "../tracking/storage/proof-upload-store";
import { parseStoredLumperCharge } from "./lumper-charge";
import type { LumperCharge } from "./lumper-charge";

/** The network and file operations one upload needs; real ones live in `proof-transport.ts`. */
export type ProofUploadTransport = {
  /** Register the file and get a presigned PUT, or learn it is already uploaded. */
  requestUpload: (
    file: ProofUpload & { fileKind: ProofFileKind; byteSize: number }
  ) => Promise<{ uploadUrl: string | null }>;
  putFile: (uploadUrl: string, localUri: string) => Promise<void>;
  /** `lumper` is the charge of a lumper receipt and null for other files. */
  finalize: (
    requestId: string,
    fileId: string,
    lumper: LumperCharge | null
  ) => Promise<void>;
  saveRecord: (
    requestId: string,
    stopId: string,
    record: string
  ) => Promise<void>;
  deleteLocalFile: (localUri: string) => void;
};

/** The phone no longer has the photo, so no retry can ever send it. */
export class ProofFileMissingError extends Error {
  constructor() {
    super("The photo is no longer on this phone");
    this.name = "ProofFileMissingError";
  }
}

/** A lumper receipt's queued amount is unreadable, so the server would refuse it forever. */
export class LumperChargeUnreadableError extends Error {
  constructor() {
    super("The lumper amount saved with this receipt is unreadable");
    this.name = "LumperChargeUnreadableError";
  }
}

/**
 * The PUT or finalize failed (object missing, mismatched or cleaned up, or no
 * signal). Always retried: the next attempt registers and uploads again.
 */
class ProofTransferError extends Error {
  constructor(cause: Error) {
    super(cause.message, { cause });
    this.name = "ProofTransferError";
  }
}

/** Refusals about the session, not the item: they clear once the driver signs in again. */
const RETRYABLE_CLIENT_STATUSES = new Set([401, 403, 408, 429]);

/**
 * A refusal no retry can change (stop removed, driver released, invalid
 * input). Auth failures, timeouts, rate limits, 5xx and network loss are
 * retried: rejecting deletes the phone's only copy of the proof.
 */
function isDefinitiveRefusal(error: Error) {
  return (
    error instanceof ProofFileMissingError ||
    error instanceof LumperChargeUnreadableError ||
    (error instanceof ApiError &&
      error.status >= 400 &&
      error.status < 500 &&
      !RETRYABLE_CLIENT_STATUSES.has(error.status))
  );
}

/**
 * Upload every item of `accountId` that is due now, one at a time, oldest
 * first. Each item ends uploaded, rejected, or failed with a scheduled retry;
 * nothing thrown by one item stops the others.
 */
export async function drainProofUploads(
  store: ProofUploadStore,
  transport: ProofUploadTransport,
  accountId: string,
  now: () => number = Date.now
) {
  const item = store.claimNextDue(accountId, now());

  if (!item) {
    return;
  }

  await uploadItem(store, transport, item, now);
  await drainProofUploads(store, transport, accountId, now);
}

async function uploadItem(
  store: ProofUploadStore,
  transport: ProofUploadTransport,
  item: ProofUpload,
  now: () => number
) {
  try {
    await sendItem(transport, item);
  } catch (error) {
    const failure = error instanceof Error ? error : new Error("Upload failed");

    if (isDefinitiveRefusal(failure)) {
      store.markRejected(item.id, failure.message, now());
      deleteLocalCopy(transport, item);
    } else {
      store.markFailed(item.id, item.attempts + 1, failure.message, now());
    }

    return;
  }

  store.markUploaded(item.id, now());
  deleteLocalCopy(transport, item);
}

async function sendItem(transport: ProofUploadTransport, item: ProofUpload) {
  if (item.item === "record") {
    await transport.saveRecord(item.requestId, item.stopId, item.record ?? "");

    return;
  }

  if (!(item.localUri && item.fileKind && item.byteSize)) {
    throw new ProofFileMissingError();
  }

  const lumper = lumperChargeOf(item);

  const { uploadUrl } = await transport.requestUpload({
    ...item,
    fileKind: item.fileKind,
    byteSize: item.byteSize,
  });

  if (!uploadUrl) {
    return;
  }

  try {
    await transport.putFile(uploadUrl, item.localUri);
    await transport.finalize(item.requestId, item.id, lumper);
  } catch (error) {
    if (error instanceof ProofFileMissingError) {
      throw error;
    }

    throw new ProofTransferError(
      error instanceof Error ? error : new Error("Upload failed")
    );
  }
}

/** The charge queued with a lumper receipt in its `record` column; null for other files. */
function lumperChargeOf(item: ProofUpload) {
  if (item.fileKind !== "lumper_receipt") {
    return null;
  }

  const lumper = parseStoredLumperCharge(item.record);

  if (!lumper) {
    throw new LumperChargeUnreadableError();
  }

  return lumper;
}

/** The item is settled either way; a leftover file only costs space. */
function deleteLocalCopy(transport: ProofUploadTransport, item: ProofUpload) {
  if (!item.localUri) {
    return;
  }

  try {
    transport.deleteLocalFile(item.localUri);
  } catch (error) {
    logger.warn("Could not delete an uploaded proof file", error);
  }
}
