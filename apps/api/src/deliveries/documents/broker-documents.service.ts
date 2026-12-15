import { randomUUID } from "node:crypto";

import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { MAX_DOCUMENTS_PER_DELIVERY } from "@roadvant/shared/delivery-documents";

import type { DeliveryDocument } from "@/core/database/schemas";
import { ObjectStorage } from "@/core/storage/object-storage";
import { checkStoredObject } from "@/core/storage/stored-object-check";

import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import { documentActivityId } from "./delivery-document-activity";
import { signedDocumentDownload } from "./delivery-document-download";
import {
  DeliveryDocumentLimitReachedException,
  DeliveryDocumentMismatchException,
  DeliveryDocumentNotFoundException,
  DeliveryDocumentNotStoredException,
  DeliveryDocumentViewMissingError,
} from "./delivery-documents.exceptions";
import { DeliveryDocumentsRepository } from "./delivery-documents.repository";
import type {
  RequestDocumentUpload,
  UpdateDocument,
} from "./dto/delivery-document.dto";

/** Long enough for a slow 25 MB upload; the browser asks again when it expires. */
export const DOCUMENT_UPLOAD_URL_TTL_SECONDS = 15 * 60;

/**
 * Broker management of a delivery's documents. Callers have already proven
 * `delivery:read` (reads) or `document:manage` (writes) in the active
 * organization; every lookup is additionally scoped to that organization and
 * delivery, so an id alone never discloses or changes a document. Files go
 * straight from the browser to object storage: the API issues an upload link
 * and confirms the object on finalize.
 */
@Injectable()
export class BrokerDocumentsService {
  constructor(
    private readonly documents: DeliveryDocumentsRepository,
    private readonly activity: ActivityWriterRepository,
    private readonly storage: ObjectStorage
  ) {}

  /** Register a pending document and return a presigned PUT for it. */
  @Transactional()
  async requestUpload(
    organizationId: string,
    deliveryId: string,
    actorId: string,
    upload: RequestDocumentUpload
  ) {
    const delivery = await this.documents.lockOrganizationDelivery(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    if (
      (await this.documents.countActiveDocuments(
        deliveryId,
        new Date(Date.now() - DOCUMENT_UPLOAD_URL_TTL_SECONDS * 1000)
      )) >= MAX_DOCUMENTS_PER_DELIVERY
    ) {
      throw new DeliveryDocumentLimitReachedException();
    }

    const documentId = randomUUID();
    // Grouped by tenant and delivery so storage can be inspected or purged per tenant.
    const storageKey = `delivery-documents/${organizationId}/${deliveryId}/${documentId}`;

    await this.documents.insert({
      id: documentId,
      organizationId,
      deliveryId,
      kind: upload.kind,
      displayName: upload.displayName,
      contentType: upload.contentType,
      byteSize: upload.byteSize,
      storageKey,
      uploadedBy: actorId,
    });

    const url = await this.storage.createUploadUrl(
      storageKey,
      { contentType: upload.contentType, byteSize: upload.byteSize },
      DOCUMENT_UPLOAD_URL_TTL_SECONDS
    );

    return {
      documentId,
      upload: {
        url,
        expiresAt: new Date(
          Date.now() + DOCUMENT_UPLOAD_URL_TTL_SECONDS * 1000
        ),
      },
    };
  }

  /**
   * Confirm that storage holds the declared object, mark the document
   * uploaded and record it in the activity timeline. Idempotent once
   * uploaded. A mismatched object is deleted; the pending row is left for
   * cleanup and the client starts a new upload.
   */
  @Transactional()
  async finalize(
    organizationId: string,
    deliveryId: string,
    documentId: string,
    actorId: string
  ) {
    const document = await this.requireDocument(
      organizationId,
      deliveryId,
      documentId
    );

    if (document.status === "uploaded") {
      return this.requireView(documentId);
    }

    const storedObjectCheck = checkStoredObject(
      document,
      await this.storage.head(document.storageKey)
    );

    if (storedObjectCheck === "missing") {
      throw new DeliveryDocumentNotStoredException();
    }

    if (storedObjectCheck === "mismatch") {
      await this.storage.deleteMany([document.storageKey]);

      throw new DeliveryDocumentMismatchException();
    }

    const uploadedAt = new Date();

    // Nothing updated means cleanup removed the row since it was read, or a
    // concurrent finalize won and recorded the activity itself.
    if (await this.documents.markUploaded(documentId, uploadedAt)) {
      await this.recordActivity(document, "uploaded", actorId, uploadedAt);
    }

    // Cleanup may have purged the pending row since it was read.
    const view = await this.documents.findUploadedView(documentId);

    if (!view) {
      throw new DeliveryDocumentNotFoundException();
    }

    return view;
  }

  /** Uploaded documents of the organization's delivery, newest first. */
  async list(organizationId: string, deliveryId: string) {
    await this.requireDelivery(organizationId, deliveryId);

    return {
      data: await this.documents.listUploaded(deliveryId, {
        driverVisibleOnly: false,
      }),
    };
  }

  /** A short-lived link that opens the document inline under its name. */
  async createDownloadUrl(
    organizationId: string,
    deliveryId: string,
    documentId: string
  ) {
    const document = await this.requireDocument(
      organizationId,
      deliveryId,
      documentId
    );

    if (document.status !== "uploaded") {
      throw new DeliveryDocumentNotFoundException();
    }

    return signedDocumentDownload(this.storage, document);
  }

  /** Rename, re-classify or change driver visibility of an uploaded document. */
  @Transactional()
  async update(
    organizationId: string,
    deliveryId: string,
    documentId: string,
    changes: UpdateDocument
  ) {
    const document = await this.requireDocument(
      organizationId,
      deliveryId,
      documentId
    );

    if (document.status !== "uploaded") {
      throw new DeliveryDocumentNotFoundException();
    }

    await this.documents.update(documentId, changes);

    return this.requireView(documentId);
  }

  /**
   * Hide the document now and record the deletion. The object stays in
   * storage until the retention cleanup purges it with the row.
   */
  @Transactional()
  async softDelete(
    organizationId: string,
    deliveryId: string,
    documentId: string,
    actorId: string
  ) {
    const document = await this.requireDocument(
      organizationId,
      deliveryId,
      documentId
    );

    const deletedAt = new Date();

    if (!(await this.documents.softDelete(documentId, actorId, deletedAt))) {
      throw new DeliveryDocumentNotFoundException();
    }

    await this.recordActivity(document, "deleted", actorId, deletedAt);
  }

  /** The document as lists show it, after a write in this transaction. */
  private async requireView(documentId: string) {
    const view = await this.documents.findUploadedView(documentId);

    if (!view) {
      throw new DeliveryDocumentViewMissingError();
    }

    return view;
  }

  private async requireDelivery(organizationId: string, deliveryId: string) {
    if (
      !(await this.documents.findOrganizationDelivery(
        organizationId,
        deliveryId
      ))
    ) {
      throw new DeliveryNotFoundException();
    }
  }

  private async requireDocument(
    organizationId: string,
    deliveryId: string,
    documentId: string
  ) {
    await this.requireDelivery(organizationId, deliveryId);

    const document = await this.documents.findActive(
      organizationId,
      deliveryId,
      documentId
    );

    if (!document) {
      throw new DeliveryDocumentNotFoundException();
    }

    return document;
  }

  private recordActivity(
    document: DeliveryDocument,
    action: "uploaded" | "deleted",
    actorId: string,
    occurredAt: Date
  ) {
    return this.activity.append({
      id: documentActivityId(document.id, action),
      deliveryId: document.deliveryId,
      occurredAt,
      actorId,
      details: {
        kind: "document",
        documentId: document.id,
        displayName: document.displayName,
        documentKind: document.kind,
        action,
      },
    });
  }
}
