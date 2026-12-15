import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { MAX_PROOF_FILES_PER_STOP } from "@roadvant/shared/proof-of-delivery";

import type { StopProofFile } from "@/core/database/schemas";
import { OrganizationLockService } from "@/core/organization-lock/organization-lock.service";
import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";
import { ObjectStorage } from "@/core/storage/object-storage";

import { LumperAccessorialsService } from "../accessorials/lumper-accessorials.service";
import {
  LumperChargeMismatchException,
  ProofCapturedInFutureException,
  ProofFileIdConflictException,
  ProofFileLimitReachedException,
  ProofFileMismatchException,
  ProofFileNotFoundException,
  ProofFileNotStoredException,
  ProofNotAcceptedException,
  ProofStopNotFoundException,
  StopProofUpsertReturnedNoRowError,
} from "./proof.exceptions";
import { canDriverAddProof, checkStoredObject } from "./proof.policy";
import { ProofRepository } from "./proof.repository";
import type {
  FinalizeProofFile,
  LumperCharge,
  RequestProofUpload,
  SaveStopProof,
} from "./proof.schema";

/** Upload links are short-lived; the phone asks again when one expires. */
export const PROOF_UPLOAD_URL_TTL_SECONDS = 15 * 60;

/** Tolerated phone clock drift when checking capture times. */
const CAPTURE_CLOCK_SKEW_MS = 5 * 60_000;

type AssignmentStop = NonNullable<
  Awaited<ReturnType<ProofRepository["findAssignmentStop"]>>
>;

/**
 * Driver writes of proof of delivery. Files go straight from the phone to
 * object storage: the API issues an upload link, then confirms the object on
 * finalize. Every operation is keyed by the driver's assignment, and only the
 * assigned driver may write; foreign stops and files look missing.
 */
@Injectable()
export class DriverProofService {
  constructor(
    private readonly proofRepository: ProofRepository,
    private readonly storage: ObjectStorage,
    private readonly lumperAccessorials: LumperAccessorialsService,
    private readonly outbox: OutboxWriter,
    private readonly organizationLock: OrganizationLockService
  ) {}

  /**
   * Register a pending file and return a presigned PUT for it. Retrying with
   * the same `fileId` returns a fresh link for the same row, or reports that
   * the file has already been uploaded.
   */
  @Transactional()
  async requestUpload(
    driverId: string,
    requestId: string,
    stopId: string,
    upload: RequestProofUpload
  ) {
    const assignmentStop = await this.requireWritableStop(
      driverId,
      requestId,
      stopId
    );

    await this.proofRepository.lockStop(stopId);

    await this.organizationLock.assertWritable(
      assignmentStop.delivery.organizationId
    );

    const existing = await this.proofRepository.findFile(upload.fileId);

    if (existing) {
      const { file } = existing;

      const sameUpload =
        file.uploadedBy === driverId &&
        file.requestId === requestId &&
        file.stopId === stopId &&
        file.kind === upload.kind &&
        file.contentType === upload.contentType &&
        file.byteSize === upload.byteSize;

      if (!sameUpload) {
        throw new ProofFileIdConflictException();
      }

      if (file.status === "uploaded") {
        return { fileId: file.id, status: "uploaded" as const, upload: null };
      }

      return this.issueUploadLink(file.id, file.objectKey, file);
    }

    const fileCount = await this.proofRepository.countStopFiles(
      stopId,
      requestId
    );

    if (fileCount >= MAX_PROOF_FILES_PER_STOP) {
      throw new ProofFileLimitReachedException();
    }

    const objectKey = proofObjectKey(assignmentStop, upload.fileId);

    await this.proofRepository.insertFile({
      id: upload.fileId,
      stopId,
      deliveryId: assignmentStop.delivery.id,
      requestId,
      kind: upload.kind,
      contentType: upload.contentType,
      byteSize: upload.byteSize,
      objectKey,
      uploadedBy: driverId,
    });

    return this.issueUploadLink(upload.fileId, objectKey, upload);
  }

  /**
   * Confirm that storage holds the declared object and mark the file
   * uploaded. Idempotent once uploaded. A mismatched object is deleted so the
   * phone can upload the file again under the same id. A lumper receipt must
   * carry the amount paid; its pending lumper charge is recorded with the
   * upload, in one transaction.
   */
  async finalize(
    driverId: string,
    requestId: string,
    fileId: string,
    body: FinalizeProofFile
  ) {
    const found = await this.proofRepository.findFile(fileId);

    if (
      !found ||
      found.file.uploadedBy !== driverId ||
      found.file.requestId !== requestId
    ) {
      throw new ProofFileNotFoundException();
    }

    const { file } = found;
    const isLumperReceipt = file.kind === "lumper_receipt";

    if (isLumperReceipt !== (body.lumper !== undefined)) {
      throw new LumperChargeMismatchException(isLumperReceipt);
    }

    if (file.status === "uploaded") {
      return { fileId, status: "uploaded" as const };
    }

    if (!canDriverAddProof(driverId, found.assignment, found.delivery.status)) {
      throw new ProofNotAcceptedException();
    }

    const stored = await this.storage.head(file.objectKey);

    const storedObjectCheck = checkStoredObject(file, stored);

    if (storedObjectCheck === "missing") {
      throw new ProofFileNotStoredException();
    }

    if (storedObjectCheck === "mismatch") {
      await this.storage.deleteMany([file.objectKey]);

      throw new ProofFileMismatchException();
    }

    await this.completeUpload(
      file,
      found.delivery.organizationId,
      body.lumper ?? null
    );

    return { fileId, status: "uploaded" as const };
  }

  @Transactional()
  private async completeUpload(
    file: StopProofFile,
    organizationId: string,
    lumper: LumperCharge | null
  ) {
    await this.organizationLock.assertWritable(organizationId);

    // Nothing updated means cleanup removed the row since it was read, or a
    // concurrent finalize won; the re-read tells the two apart.
    if (!(await this.proofRepository.markFileUploaded(file.id, new Date()))) {
      const fileAfterConflict = await this.proofRepository.findFile(file.id);

      if (fileAfterConflict?.file.status !== "uploaded") {
        throw new ProofFileNotFoundException();
      }

      return;
    }

    if (lumper) {
      await this.lumperAccessorials.recordReceipt({
        organizationId,
        deliveryId: file.deliveryId,
        stopId: file.stopId,
        receiptFileId: file.id,
        driverId: file.uploadedBy,
        amountCents: lumper.amountCents,
        paymentNote: lumper.paymentNote,
      });
    }
  }

  /**
   * Create or replace the stop's proof record; the latest save wins. The
   * organization is notified of the first save only.
   */
  @Transactional()
  async saveStopProof(
    driverId: string,
    requestId: string,
    stopId: string,
    proof: SaveStopProof
  ) {
    const assignmentStop = await this.requireWritableStop(
      driverId,
      requestId,
      stopId
    );

    await this.organizationLock.assertWritable(
      assignmentStop.delivery.organizationId
    );

    const capturedAt = new Date(proof.capturedAt);

    if (capturedAt.getTime() > Date.now() + CAPTURE_CLOCK_SKEW_MS) {
      throw new ProofCapturedInFutureException();
    }

    const saved = await this.proofRepository.upsertStopProof({
      stopId,
      deliveryId: assignmentStop.delivery.id,
      requestId,
      outcome: proof.outcome,
      receiverName: proof.receiverName,
      sealNumber: proof.sealNumber,
      note: proof.note,
      capturedBy: driverId,
      capturedAt,
    });

    if (!saved) {
      throw new StopProofUpsertReturnedNoRowError();
    }

    // Notifications decide who is told, after commit; later edits notify nobody.
    await this.outbox.add(
      OUTBOX_TOPICS.proofUploaded,
      assignmentStop.delivery.id,
      {
        version: 1,
        deliveryId: assignmentStop.delivery.id,
        stopId,
        actorId: driverId,
      }
    );

    return saved;
  }

  private async requireWritableStop(
    driverId: string,
    requestId: string,
    stopId: string
  ) {
    const assignmentStop = await this.proofRepository.findAssignmentStop(
      requestId,
      stopId
    );

    if (
      !assignmentStop ||
      assignmentStop.assignment.matchedUserId !== driverId
    ) {
      throw new ProofStopNotFoundException();
    }

    if (
      !canDriverAddProof(
        driverId,
        assignmentStop.assignment,
        assignmentStop.delivery.status
      )
    ) {
      throw new ProofNotAcceptedException();
    }

    return assignmentStop;
  }

  private async issueUploadLink(
    fileId: string,
    objectKey: string,
    upload: { contentType: string; byteSize: number }
  ) {
    const expiresAt = new Date(
      Date.now() + PROOF_UPLOAD_URL_TTL_SECONDS * 1000
    );

    const url = await this.storage.createUploadUrl(
      objectKey,
      { contentType: upload.contentType, byteSize: upload.byteSize },
      PROOF_UPLOAD_URL_TTL_SECONDS
    );

    return { fileId, status: "pending" as const, upload: { url, expiresAt } };
  }
}

/** Grouped by tenant and delivery so storage can be inspected or purged per tenant. */
function proofObjectKey({ delivery, stop }: AssignmentStop, fileId: string) {
  return `proof-of-delivery/${delivery.organizationId}/${delivery.id}/${stop.id}/${fileId}.jpg`;
}

export {
  finalizeProofFileResponseSchema,
  finalizeProofFileSchema,
  proofUploadResponseSchema,
  requestProofUploadSchema,
  saveStopProofSchema,
  stopProofResponseSchema,
} from "./proof.schema";
