import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import { ObjectStorage } from "@/core/storage/object-storage";

import { DeliveryDocumentsRepository } from "../delivery-documents.repository";

/** A pending document this old will never be finalized: its upload link expired long ago. */
export const ABANDONED_DOCUMENT_AGE_MS = 24 * 60 * 60_000;

/** How long a deleted document's file is kept before it is purged for good. */
export const DELETED_DOCUMENT_RETENTION_MS = 30 * 24 * 60 * 60_000;

const CLEANUP_BATCH_SIZE = 500;

@Injectable()
export class DocumentCleanupService {
  constructor(
    private readonly documents: DeliveryDocumentsRepository,
    private readonly storage: ObjectStorage
  ) {}

  /**
   * Purge one batch of abandoned uploads and deleted documents past their
   * retention, rows and objects together: if storage fails, the transaction
   * rolls back and the next run retries, so no row is left without its
   * object or vice versa. Returns how many documents were purged.
   */
  @Transactional()
  async purgeBatch(now: Date) {
    const purged = await this.documents.deletePurgeable(
      {
        abandonedBefore: new Date(now.getTime() - ABANDONED_DOCUMENT_AGE_MS),
        deletedBefore: new Date(now.getTime() - DELETED_DOCUMENT_RETENTION_MS),
      },
      CLEANUP_BATCH_SIZE
    );

    await this.storage.deleteMany(
      purged.map((document) => document.storageKey)
    );

    return purged.length;
  }
}
