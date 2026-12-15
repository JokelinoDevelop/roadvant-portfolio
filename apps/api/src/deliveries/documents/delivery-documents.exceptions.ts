import { ConflictException, NotFoundException } from "@nestjs/common";
import { MAX_DOCUMENTS_PER_DELIVERY } from "@roadvant/shared/delivery-documents";

/** Missing, foreign, deleted and (for drivers) hidden documents look the same. */
export class DeliveryDocumentNotFoundException extends NotFoundException {
  constructor() {
    super("Document not found");
  }
}

export class DeliveryDocumentLimitReachedException extends ConflictException {
  constructor() {
    super(
      `A delivery can have at most ${MAX_DOCUMENTS_PER_DELIVERY} documents`
    );
  }
}

/** Finalize ran before storage had the object; the client uploads again. */
export class DeliveryDocumentNotStoredException extends ConflictException {
  constructor() {
    super("The file has not been uploaded yet");
  }
}

/** The stored object was discarded; the client starts a new upload. */
export class DeliveryDocumentMismatchException extends ConflictException {
  constructor() {
    super("The uploaded file does not match the declared size or type");
  }
}

/** A document read back in the transaction that just wrote it was not there. */
export class DeliveryDocumentViewMissingError extends Error {
  constructor() {
    super("Delivery document was not found after writing it");
    this.name = "DeliveryDocumentViewMissingError";
  }
}

/** There is nothing to put in the archive yet. */
export class DeliveryDocumentsArchiveEmptyException extends ConflictException {
  constructor() {
    super("This delivery has no documents or proof files to download yet");
  }
}
