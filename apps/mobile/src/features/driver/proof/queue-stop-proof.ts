import type { ProofFileKind } from "@roadvant/shared/proof-of-delivery";
import { randomUUID } from "expo-crypto";

import { proofUploadStore } from "../tracking/storage/tracking-database";
import type { LumperCharge } from "./lumper-charge";
import type { ProofRecord } from "./proof-record";
import { syncProofUploads } from "./proof-upload-runtime";

export type CapturedProofFile = {
  /** Generated at capture; also the file's id on the server. */
  id: string;
  kind: ProofFileKind;
  localUri: string;
  byteSize: number;
};

export type CapturedLumperReceipt = {
  file: CapturedProofFile;
  charge: LumperCharge;
};

type QueueStopProofInput = {
  accountId: string;
  requestId: string;
  stopId: string;
  files: CapturedProofFile[];
  lumperReceipts: CapturedLumperReceipt[];
  record: ProofRecord;
};

/**
 * Hand a stop's captures to the upload queue and start uploading. The queue
 * owns them from here: they upload with retry, across restarts, once online.
 */
export async function queueStopProof({
  accountId,
  requestId,
  stopId,
  files,
  lumperReceipts,
  record,
}: QueueStopProofInput) {
  const store = await proofUploadStore();
  const now = Date.now();
  const scope = { accountId, requestId, stopId };

  for (const file of files) {
    store.addFile(
      {
        ...scope,
        id: file.id,
        fileKind: file.kind,
        localUri: file.localUri,
        byteSize: file.byteSize,
      },
      now
    );
  }

  // The charge travels with its receipt and is sent when the receipt is finalized.
  for (const { file, charge } of lumperReceipts) {
    store.addFile(
      {
        ...scope,
        id: file.id,
        fileKind: file.kind,
        localUri: file.localUri,
        byteSize: file.byteSize,
        record: JSON.stringify(charge),
      },
      now
    );
  }

  store.saveRecord(
    { ...scope, id: randomUUID(), record: JSON.stringify(record) },
    now
  );

  void syncProofUploads(accountId);
}
