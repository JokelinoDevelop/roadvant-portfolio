import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import { ObjectStorage } from "@/core/storage/object-storage";

import { ProofRepository } from "../proof.repository";

/** A pending file this old will never be finalized: its upload link expired long ago. */
export const ABANDONED_UPLOAD_AGE_MS = 24 * 60 * 60_000;

const CLEANUP_BATCH_SIZE = 500;

@Injectable()
export class AbandonedUploadsService {
  constructor(
    private readonly proofRepository: ProofRepository,
    private readonly storage: ObjectStorage
  ) {}

  /**
   * Delete one batch of abandoned pending files and their objects. Rows and
   * objects go together: if storage fails, the transaction rolls back and the
   * next run retries, so no row is left without its object or vice versa. A
   * concurrent finalize waits on the deleted rows and then finds nothing.
   * Returns how many files were removed.
   */
  @Transactional()
  async deleteBatch(now: Date) {
    const deleted = await this.proofRepository.deleteAbandonedFiles(
      new Date(now.getTime() - ABANDONED_UPLOAD_AGE_MS),
      CLEANUP_BATCH_SIZE
    );

    await this.storage.deleteMany(deleted.map((file) => file.objectKey));

    return deleted.length;
  }
}
