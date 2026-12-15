import { Injectable } from "@nestjs/common";

import { ObjectStorage } from "@/core/storage/object-storage";
import { DriverRequestNotFoundException } from "@/deliveries/driver-requests/driver-requests.exceptions";

import { signedDocumentDownload } from "./delivery-document-download";
import { DeliveryDocumentNotFoundException } from "./delivery-documents.exceptions";
import { DeliveryDocumentsRepository } from "./delivery-documents.repository";

/**
 * Driver reads of the documents a broker shared with them. Access is keyed by
 * the driver's own accepted assignment; documents not marked visible to the
 * driver, and assignments of other drivers, look missing.
 */
@Injectable()
export class DriverDocumentsService {
  constructor(
    private readonly documents: DeliveryDocumentsRepository,
    private readonly storage: ObjectStorage
  ) {}

  /** Driver-visible uploaded documents of the assignment's delivery, newest first. */
  async list(driverId: string, requestId: string) {
    const { deliveryId } = await this.requireAssignment(driverId, requestId);

    const documents = await this.documents.listUploaded(deliveryId, {
      driverVisibleOnly: true,
    });

    // Drivers see what the file is, not who in the broker's team uploaded it.
    return {
      data: documents.map((document) => ({
        id: document.id,
        kind: document.kind,
        displayName: document.displayName,
        contentType: document.contentType,
        byteSize: document.byteSize,
        uploadedAt: document.uploadedAt,
      })),
    };
  }

  async createDownloadUrl(
    driverId: string,
    requestId: string,
    documentId: string
  ) {
    const { deliveryId } = await this.requireAssignment(driverId, requestId);

    const document = await this.documents.findDriverVisible(
      deliveryId,
      documentId
    );

    if (!document) {
      throw new DeliveryDocumentNotFoundException();
    }

    return signedDocumentDownload(this.storage, document);
  }

  private async requireAssignment(driverId: string, requestId: string) {
    const assignment = await this.documents.findDriverAssignment(
      requestId,
      driverId
    );

    if (!assignment) {
      throw new DriverRequestNotFoundException();
    }

    return assignment;
  }
}
