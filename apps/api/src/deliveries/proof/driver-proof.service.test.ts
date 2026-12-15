import { MAX_PROOF_FILES_PER_STOP } from "@roadvant/shared/proof-of-delivery";
import { beforeEach, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import type { StopProofFile } from "@/core/database/schemas";
import type { OrganizationLockService } from "@/core/organization-lock/organization-lock.service";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";
import { ObjectStorage } from "@/core/storage/object-storage";

import { LumperAccessorialsService } from "../accessorials/lumper-accessorials.service";
import { DriverProofService } from "./driver-proof.service";
import {
  LumperChargeMismatchException,
  ProofFileIdConflictException,
  ProofFileLimitReachedException,
  ProofFileMismatchException,
  ProofFileNotFoundException,
  ProofFileNotStoredException,
  ProofNotAcceptedException,
} from "./proof.exceptions";
import { ProofRepository } from "./proof.repository";

const DRIVER_ID = "driver-1";
const REQUEST_ID = "request-1";
const STOP_ID = "stop-1";
const FILE_ID = "file-1";

const pendingFile: StopProofFile = {
  id: FILE_ID,
  stopId: STOP_ID,
  deliveryId: "delivery-1",
  requestId: REQUEST_ID,
  kind: "bol_photo",
  contentType: "image/jpeg",
  byteSize: 2048,
  objectKey: "proof-of-delivery/org-1/delivery-1/stop-1/file-1.jpg",
  status: "pending",
  uploadedBy: DRIVER_ID,
  createdAt: new Date("2026-11-10T10:00:00Z"),
  uploadedAt: null,
};

const acceptedAssignment = {
  state: "accepted" as const,
  matchedUserId: DRIVER_ID,
};

const activeDelivery = {
  id: "delivery-1",
  organizationId: "org-1",
  loadNumber: "L-100",
  status: "active" as const,
};

const assignmentStop = { id: STOP_ID, locationName: null, position: 0 };

const upload = {
  fileId: FILE_ID,
  kind: "bol_photo" as const,
  contentType: "image/jpeg" as const,
  byteSize: 2048,
};

describe(DriverProofService, () => {
  let repository: ReturnType<typeof mock<ProofRepository>>;
  let storage: ReturnType<typeof mock<ObjectStorage>>;
  let lumperAccessorials: ReturnType<typeof mock<LumperAccessorialsService>>;
  let service: DriverProofService;

  beforeEach(() => {
    repository = mock<ProofRepository>();
    storage = mock<ObjectStorage>();

    repository.findFile.mockResolvedValue({
      file: pendingFile,
      assignment: acceptedAssignment,
      delivery: activeDelivery,
    });

    repository.findAssignmentStop.mockResolvedValue({
      assignment: acceptedAssignment,
      delivery: activeDelivery,
      stop: assignmentStop,
    });

    repository.markFileUploaded.mockResolvedValue({ id: FILE_ID });
    storage.createUploadUrl.mockResolvedValue("https://storage.test/put");
    lumperAccessorials = mock<LumperAccessorialsService>();

    service = new DriverProofService(
      repository,
      storage,
      lumperAccessorials,
      mock<OutboxWriter>(),
      mock<OrganizationLockService>()
    );
  });

  describe("finalize", () => {
    it("records the lumper charge with a lumper receipt's upload", async () => {
      repository.findFile.mockResolvedValue({
        file: { ...pendingFile, kind: "lumper_receipt" },
        assignment: acceptedAssignment,
        delivery: activeDelivery,
      });

      storage.head.mockResolvedValue({
        byteSize: 2048,
        contentType: "image/jpeg",
      });

      await service.finalize(DRIVER_ID, REQUEST_ID, FILE_ID, {
        lumper: { amountCents: 15_000, paymentNote: "Comcheck" },
      });

      expect(lumperAccessorials.recordReceipt).toHaveBeenCalledWith({
        organizationId: "org-1",
        deliveryId: "delivery-1",
        stopId: STOP_ID,
        receiptFileId: FILE_ID,
        driverId: DRIVER_ID,
        amountCents: 15_000,
        paymentNote: "Comcheck",
      });
    });

    it("rejects a lumper receipt without its amount, and an amount on other files", async () => {
      repository.findFile.mockResolvedValueOnce({
        file: { ...pendingFile, kind: "lumper_receipt" },
        assignment: acceptedAssignment,
        delivery: activeDelivery,
      });

      await expect(
        service.finalize(DRIVER_ID, REQUEST_ID, FILE_ID, {})
      ).rejects.toBeInstanceOf(LumperChargeMismatchException);

      await expect(
        service.finalize(DRIVER_ID, REQUEST_ID, FILE_ID, {
          lumper: { amountCents: 100, paymentNote: null },
        })
      ).rejects.toBeInstanceOf(LumperChargeMismatchException);

      expect(storage.head).not.toHaveBeenCalled();
      expect(repository.markFileUploaded).not.toHaveBeenCalled();
    });

    it("marks the file uploaded when storage holds the declared object", async () => {
      storage.head.mockResolvedValue({
        byteSize: 2048,
        contentType: "image/jpeg",
      });

      await expect(
        service.finalize(DRIVER_ID, REQUEST_ID, FILE_ID, {})
      ).resolves.toStrictEqual({ fileId: FILE_ID, status: "uploaded" });

      expect(repository.markFileUploaded).toHaveBeenCalledWith(
        FILE_ID,
        expect.any(Date)
      );
    });

    it("rejects a file that never reached storage and keeps it pending", async () => {
      storage.head.mockReset();

      await expect(
        service.finalize(DRIVER_ID, REQUEST_ID, FILE_ID, {})
      ).rejects.toThrow(ProofFileNotStoredException);

      expect(repository.markFileUploaded).not.toHaveBeenCalled();
    });

    it.each([
      ["size", { byteSize: 1024, contentType: "image/jpeg" }],
      ["type", { byteSize: 2048, contentType: "text/html" }],
      ["missing type", { byteSize: 2048, contentType: null }],
    ])(
      "discards an object with a different %s so the phone can upload again",
      async (_label, stored) => {
        storage.head.mockResolvedValue(stored);

        await expect(
          service.finalize(DRIVER_ID, REQUEST_ID, FILE_ID, {})
        ).rejects.toThrow(ProofFileMismatchException);

        expect(storage.deleteMany).toHaveBeenCalledWith([
          pendingFile.objectKey,
        ]);

        expect(repository.markFileUploaded).not.toHaveBeenCalled();
      }
    );

    it("is idempotent once uploaded without consulting storage", async () => {
      repository.findFile.mockResolvedValue({
        file: { ...pendingFile, status: "uploaded", uploadedAt: new Date() },
        assignment: acceptedAssignment,
        delivery: activeDelivery,
      });

      await expect(
        service.finalize(DRIVER_ID, REQUEST_ID, FILE_ID, {})
      ).resolves.toStrictEqual({ fileId: FILE_ID, status: "uploaded" });

      expect(storage.head).not.toHaveBeenCalled();
    });

    it("hides files of another driver or assignment", async () => {
      await expect(
        service.finalize("other-driver", REQUEST_ID, FILE_ID, {})
      ).rejects.toThrow(ProofFileNotFoundException);

      await expect(
        service.finalize(DRIVER_ID, "other-request", FILE_ID, {})
      ).rejects.toThrow(ProofFileNotFoundException);

      expect(storage.head).not.toHaveBeenCalled();
    });

    it("rejects finalizing after the driver was released", async () => {
      repository.findFile.mockResolvedValue({
        file: pendingFile,
        assignment: { ...acceptedAssignment, state: "cancelled" },
        delivery: activeDelivery,
      });

      await expect(
        service.finalize(DRIVER_ID, REQUEST_ID, FILE_ID, {})
      ).rejects.toThrow(ProofNotAcceptedException);
    });

    it("reports a file removed by cleanup during finalize as missing", async () => {
      storage.head.mockResolvedValue({
        byteSize: 2048,
        contentType: "image/jpeg",
      });

      repository.markFileUploaded.mockReset();

      // Found before the head check, gone when re-read after the update.
      repository.findFile.mockReset();

      repository.findFile.mockResolvedValueOnce({
        file: pendingFile,
        assignment: acceptedAssignment,
        delivery: activeDelivery,
      });

      await expect(
        service.finalize(DRIVER_ID, REQUEST_ID, FILE_ID, {})
      ).rejects.toThrow(ProofFileNotFoundException);
    });
  });

  describe("requestUpload", () => {
    beforeEach(() => {
      repository.findFile.mockReset();
    });

    it("registers a pending file under the tenant's delivery and returns a link", async () => {
      const response = await service.requestUpload(
        DRIVER_ID,
        REQUEST_ID,
        STOP_ID,
        upload
      );

      expect(response).toMatchObject({
        fileId: FILE_ID,
        status: "pending",
        upload: { url: "https://storage.test/put" },
      });

      expect(repository.insertFile).toHaveBeenCalledWith(
        expect.objectContaining({
          id: FILE_ID,
          objectKey: "proof-of-delivery/org-1/delivery-1/stop-1/file-1.jpg",
          uploadedBy: DRIVER_ID,
        })
      );
    });

    it("reissues a link for a retried pending file without a second row", async () => {
      repository.findFile.mockResolvedValue({
        file: pendingFile,
        assignment: acceptedAssignment,
        delivery: activeDelivery,
      });

      await expect(
        service.requestUpload(DRIVER_ID, REQUEST_ID, STOP_ID, upload)
      ).resolves.toMatchObject({ status: "pending" });

      expect(repository.insertFile).not.toHaveBeenCalled();
    });

    it("reports a retried, already uploaded file without a link", async () => {
      repository.findFile.mockResolvedValue({
        file: { ...pendingFile, status: "uploaded", uploadedAt: new Date() },
        assignment: acceptedAssignment,
        delivery: activeDelivery,
      });

      await expect(
        service.requestUpload(DRIVER_ID, REQUEST_ID, STOP_ID, upload)
      ).resolves.toStrictEqual({
        fileId: FILE_ID,
        status: "uploaded",
        upload: null,
      });
    });

    it("rejects reusing a file id for a different upload", async () => {
      repository.findFile.mockResolvedValue({
        file: pendingFile,
        assignment: acceptedAssignment,
        delivery: activeDelivery,
      });

      await expect(
        service.requestUpload(DRIVER_ID, REQUEST_ID, STOP_ID, {
          ...upload,
          byteSize: 4096,
        })
      ).rejects.toThrow(ProofFileIdConflictException);
    });

    it("enforces the per-stop file cap", async () => {
      repository.countStopFiles.mockResolvedValue(MAX_PROOF_FILES_PER_STOP);

      await expect(
        service.requestUpload(DRIVER_ID, REQUEST_ID, STOP_ID, upload)
      ).rejects.toThrow(ProofFileLimitReachedException);

      expect(repository.insertFile).not.toHaveBeenCalled();
    });

    it("accepts uploads after completion but not on a cancelled delivery", async () => {
      repository.findAssignmentStop.mockResolvedValue({
        assignment: acceptedAssignment,
        delivery: { ...activeDelivery, status: "completed" },
        stop: assignmentStop,
      });

      await expect(
        service.requestUpload(DRIVER_ID, REQUEST_ID, STOP_ID, upload)
      ).resolves.toMatchObject({ status: "pending" });

      repository.findAssignmentStop.mockResolvedValue({
        assignment: acceptedAssignment,
        delivery: { ...activeDelivery, status: "cancelled" },
        stop: assignmentStop,
      });

      await expect(
        service.requestUpload(DRIVER_ID, REQUEST_ID, STOP_ID, upload)
      ).rejects.toThrow(ProofNotAcceptedException);
    });
  });
});
