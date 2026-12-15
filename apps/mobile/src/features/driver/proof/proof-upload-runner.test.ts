// @vitest-environment node
/// <reference types="node" />
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { ApiError } from "@roadvant/api-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  proofRetryDelayMs,
  ProofUploadStore,
} from "../tracking/storage/proof-upload-store";
import { openTestDatabase } from "../tracking/storage/tracking-sqlite.test-utils";
import { drainProofUploads } from "./proof-upload-runner";
import type { ProofUploadTransport } from "./proof-upload-runner";

const accountId = "10000000-0000-4000-8000-000000000001";
const otherAccountId = "10000000-0000-4000-8000-000000000002";
const requestId = "40000000-0000-4000-8000-000000000001";
const stopId = "60000000-0000-4000-8000-000000000001";
const fileId = "50000000-0000-4000-8000-000000000001";
const secondFileId = "50000000-0000-4000-8000-000000000002";

const bolPhoto = {
  id: fileId,
  accountId,
  requestId,
  stopId,
  fileKind: "bol_photo" as const,
  localUri: "file:///proof/bol.jpg",
  byteSize: 2048,
};

const record = JSON.stringify({
  outcome: "clean",
  receiverName: "Dana",
  sealNumber: null,
  note: null,
  capturedAt: "2026-11-10T12:00:00.000Z",
});

function fakeTransport() {
  return {
    requestUpload: vi
      .fn<ProofUploadTransport["requestUpload"]>()
      .mockResolvedValue({ uploadUrl: "https://storage.test/put" }),
    putFile: vi.fn<ProofUploadTransport["putFile"]>().mockResolvedValue(),
    finalize: vi.fn<ProofUploadTransport["finalize"]>().mockResolvedValue(),
    saveRecord: vi.fn<ProofUploadTransport["saveRecord"]>().mockResolvedValue(),
    deleteLocalFile: vi.fn<ProofUploadTransport["deleteLocalFile"]>(),
  };
}

function statusOf(store: ProofUploadStore, id: string) {
  return store
    .listForRequest(accountId, requestId)
    .find((row) => row.id === id);
}

describe("proof upload queue", () => {
  let database: ReturnType<typeof openTestDatabase>;
  let store: ProofUploadStore;
  let transport: ReturnType<typeof fakeTransport>;
  let clock: number;
  const now = () => clock;

  beforeEach(() => {
    database = openTestDatabase();
    store = new ProofUploadStore(database.db);
    transport = fakeTransport();
    clock = 1_000_000;
  });

  afterEach(() => {
    database.close();
  });

  it("registers, uploads and finalizes a file, then deletes the local copy", async () => {
    store.addFile(bolPhoto, clock);

    await drainProofUploads(store, transport, accountId, now);

    expect(transport.putFile).toHaveBeenCalledWith(
      "https://storage.test/put",
      bolPhoto.localUri
    );

    expect(transport.finalize).toHaveBeenCalledWith(requestId, fileId, null);
    expect(transport.deleteLocalFile).toHaveBeenCalledWith(bolPhoto.localUri);

    expect(statusOf(store, fileId)).toMatchObject({
      status: "uploaded",
      localUri: null,
    });
  });

  it("finalizes a lumper receipt with the charge queued alongside it", async () => {
    const charge = { amountCents: 18_500, paymentNote: "Comcheck" };

    store.addFile(
      {
        ...bolPhoto,
        fileKind: "lumper_receipt",
        record: JSON.stringify(charge),
      },
      clock
    );

    await drainProofUploads(store, transport, accountId, now);

    expect(transport.finalize).toHaveBeenCalledWith(requestId, fileId, charge);
    expect(statusOf(store, fileId)).toMatchObject({ status: "uploaded" });
  });

  it("rejects a lumper receipt whose queued charge is unreadable without sending it", async () => {
    store.addFile(
      { ...bolPhoto, fileKind: "lumper_receipt", record: "{broken" },
      clock
    );

    await drainProofUploads(store, transport, accountId, now);

    expect(transport.requestUpload).not.toHaveBeenCalled();
    expect(statusOf(store, fileId)).toMatchObject({ status: "rejected" });
  });

  it("skips the upload when the server already has the file", async () => {
    transport.requestUpload.mockResolvedValue({ uploadUrl: null });
    store.addFile(bolPhoto, clock);

    await drainProofUploads(store, transport, accountId, now);

    expect(transport.putFile).not.toHaveBeenCalled();
    expect(statusOf(store, fileId)?.status).toBe("uploaded");
  });

  it("retries a failed upload with backoff and starts over from registration", async () => {
    store.addFile(bolPhoto, clock);

    transport.putFile.mockRejectedValueOnce(
      new Error("Network request failed")
    );

    await drainProofUploads(store, transport, accountId, now);

    expect(statusOf(store, fileId)).toMatchObject({
      status: "failed",
      attempts: 1,
      nextAttemptAt: clock + proofRetryDelayMs(1),
      lastError: "Network request failed",
      localUri: bolPhoto.localUri,
    });

    // Not due yet: nothing is sent before the backoff elapses.
    clock += proofRetryDelayMs(1) - 1;
    await drainProofUploads(store, transport, accountId, now);
    expect(transport.requestUpload).toHaveBeenCalledOnce();

    clock += 1;
    await drainProofUploads(store, transport, accountId, now);

    expect(transport.requestUpload).toHaveBeenCalledTimes(2);
    expect(statusOf(store, fileId)?.status).toBe("uploaded");
  });

  it("retries when finalize finds no matching object, even though the API answered 409", async () => {
    store.addFile(bolPhoto, clock);

    transport.finalize.mockRejectedValueOnce(
      new ApiError(
        "The uploaded file does not match the declared size or type",
        409
      )
    );

    await drainProofUploads(store, transport, accountId, now);

    expect(statusOf(store, fileId)?.status).toBe("failed");
    expect(transport.deleteLocalFile).not.toHaveBeenCalled();
  });

  it("rejects for good when registration is refused and stops retrying", async () => {
    store.addFile(bolPhoto, clock);

    transport.requestUpload.mockRejectedValue(
      new ApiError("Proof can no longer be added to this delivery", 409)
    );

    await drainProofUploads(store, transport, accountId, now);
    clock += proofRetryDelayMs(10);
    await drainProofUploads(store, transport, accountId, now);

    expect(transport.requestUpload).toHaveBeenCalledOnce();

    expect(statusOf(store, fileId)).toMatchObject({
      status: "rejected",
      lastError: "Proof can no longer be added to this delivery",
    });

    expect(store.nextAttemptAt(accountId)).toBeNull();
  });

  it("keeps retrying server errors and rate limits", async () => {
    store.addFile(bolPhoto, clock);
    transport.requestUpload.mockRejectedValueOnce(new ApiError("Busy", 503));

    await drainProofUploads(store, transport, accountId, now);

    expect(statusOf(store, fileId)?.status).toBe("failed");
  });

  it("keeps proof queued when the session is rejected, so signing in again sends it", async () => {
    store.addFile(bolPhoto, clock);

    transport.requestUpload.mockRejectedValueOnce(
      new ApiError("Unauthorized", 401)
    );

    await drainProofUploads(store, transport, accountId, now);

    expect(statusOf(store, fileId)).toMatchObject({
      status: "failed",
      localUri: bolPhoto.localUri,
    });

    expect(transport.deleteLocalFile).not.toHaveBeenCalled();
  });

  it("sends a record edited during its upload instead of marking the edit uploaded", async () => {
    const edited = record.replace("Dana", "Dana Whitfield");

    store.saveRecord(
      { id: "record-1", accountId, requestId, stopId, record },
      clock
    );

    transport.saveRecord.mockImplementationOnce(() => {
      // The driver corrects the record while the first save is in flight.
      store.saveRecord(
        { id: "record-2", accountId, requestId, stopId, record: edited },
        clock
      );

      return Promise.resolve();
    });

    await drainProofUploads(store, transport, accountId, now);

    expect(transport.saveRecord).toHaveBeenNthCalledWith(
      2,
      requestId,
      stopId,
      edited
    );

    expect(store.listForRequest(accountId, requestId)).toStrictEqual([
      expect.objectContaining({
        item: "record",
        record: edited,
        status: "uploaded",
      }),
    ]);
  });

  it("caps the backoff so a driver regaining signal waits at most 15 minutes", () => {
    expect(proofRetryDelayMs(1)).toBe(30_000);
    expect(proofRetryDelayMs(3)).toBe(120_000);
    expect(proofRetryDelayMs(50)).toBe(15 * 60_000);
  });

  it("keeps one record per stop and sends only the latest", async () => {
    store.saveRecord(
      { id: "record-1", accountId, requestId, stopId, record: "{}" },
      clock
    );

    clock += 1;

    store.saveRecord(
      { id: "record-2", accountId, requestId, stopId, record },
      clock
    );

    await drainProofUploads(store, transport, accountId, now);

    expect(transport.saveRecord).toHaveBeenCalledExactlyOnceWith(
      requestId,
      stopId,
      record
    );

    expect(store.listForRequest(accountId, requestId)).toHaveLength(1);
  });

  it("uploads only the signed-in account's items", async () => {
    store.addFile({ ...bolPhoto, accountId: otherAccountId }, clock);
    store.addFile({ ...bolPhoto, id: secondFileId }, clock);

    await drainProofUploads(store, transport, accountId, now);

    expect(transport.requestUpload).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: secondFileId })
    );
  });

  it("survives a restart mid-upload and retries the interrupted item", async () => {
    const directory = mkdtempSync(path.join(tmpdir(), "proof-queue-"));
    const filename = path.join(directory, "queue.db");
    const before = openTestDatabase(filename);
    const storeBefore = new ProofUploadStore(before.db);

    storeBefore.addFile(bolPhoto, clock);
    // The app dies after claiming the item, before any outcome is recorded.
    storeBefore.claimNextDue(accountId, clock);
    before.close();

    const after = openTestDatabase(filename);
    const storeAfter = new ProofUploadStore(after.db);
    expect(storeAfter.claimNextDue(accountId, clock)).toBeUndefined();

    storeAfter.releaseInterrupted(clock);
    await drainProofUploads(storeAfter, transport, accountId, now);

    expect(storeAfter.listForRequest(accountId, requestId)).toStrictEqual([
      expect.objectContaining({ id: fileId, status: "uploaded" }),
    ]);

    after.close();
  });

  it("notifies listeners on every change so status stays live", () => {
    const listener = vi.fn<() => void>();
    const unsubscribe = store.subscribe(listener);

    store.addFile(bolPhoto, clock);
    store.claimNextDue(accountId, clock);
    unsubscribe();
    store.markUploaded(fileId, clock);

    expect(listener).toHaveBeenCalledTimes(2);
  });
});
