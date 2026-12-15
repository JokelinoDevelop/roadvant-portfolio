import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { MAX_PROOF_FILES_PER_STOP } from "@roadvant/shared/proof-of-delivery";

/** Missing and foreign stops are indistinguishable to the driver. */
export class ProofStopNotFoundException extends NotFoundException {
  constructor() {
    super("Stop not found");
  }
}

/** Missing, foreign and abandoned (cleaned up) files are indistinguishable. */
export class ProofFileNotFoundException extends NotFoundException {
  constructor() {
    super("Proof file not found");
  }
}

/** The assignment is no longer accepted, or its delivery is not active or completed. */
export class ProofNotAcceptedException extends ConflictException {
  constructor() {
    super("Proof can no longer be added to this delivery");
  }
}

export class ProofFileLimitReachedException extends ConflictException {
  constructor() {
    super(`A stop can have at most ${MAX_PROOF_FILES_PER_STOP} proof files`);
  }
}

/** A retried file id must describe the same upload as the first request. */
export class ProofFileIdConflictException extends ConflictException {
  constructor() {
    super("This file id is already used for a different upload");
  }
}

/** Finalize ran before storage had the object; the client uploads again. */
export class ProofFileNotStoredException extends ConflictException {
  constructor() {
    super("The file has not been uploaded yet");
  }
}

/** The stored object was discarded; the client uploads the file again. */
export class ProofFileMismatchException extends ConflictException {
  constructor() {
    super("The uploaded file does not match the declared size or type");
  }
}

export class ProofCapturedInFutureException extends BadRequestException {
  constructor() {
    super({
      errors: [{ message: "Must not be in the future", path: ["capturedAt"] }],
      message: "Capture time must not be in the future",
    });
  }
}

export class StopProofUpsertReturnedNoRowError extends Error {
  constructor() {
    super("Stop proof upsert returned no row");
    this.name = "StopProofUpsertReturnedNoRowError";
  }
}

/** A lumper receipt needs its amount, and only a lumper receipt carries one. */
export class LumperChargeMismatchException extends BadRequestException {
  constructor(isLumperReceipt: boolean) {
    super({
      errors: [
        {
          message: isLumperReceipt
            ? "Required for a lumper receipt"
            : "Only a lumper receipt carries a lumper charge",
          path: ["lumper"],
        },
      ],
      message: isLumperReceipt
        ? "A lumper receipt needs the amount paid"
        : "Only a lumper receipt carries a lumper charge",
    });
  }
}
