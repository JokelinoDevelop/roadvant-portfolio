import { ConflictException, NotFoundException } from "@nestjs/common";

/** Asking needs an active load whose driver has started it. */
export class CheckInNoDriverOnTheRoadException extends ConflictException {
  constructor() {
    super("This load has no driver on the road to check in with");
  }
}

/** One check-in waits for the driver at a time. */
export class CheckInAlreadyOpenException extends ConflictException {
  constructor() {
    super("A check-in is already waiting for the driver's reply");
  }
}

export class CheckInNotFoundException extends NotFoundException {
  constructor() {
    super("Check-in not found");
  }
}

/** The check-in was answered, expired or voided before this answer arrived. */
export class CheckInClosedException extends ConflictException {
  constructor(reason: "answered" | "expired" | "voided") {
    const messages = {
      answered: "This check-in was already answered",
      expired: "This check-in expired before your reply",
      voided: "This check-in no longer applies",
    } as const;

    super(messages[reason]);
  }
}

/** An insert or update that returns no row is a server fault, never a client error. */
export class CheckInWriteReturnedNoRowError extends Error {
  constructor() {
    super("Writing a check-in returned no row");
    this.name = "CheckInWriteReturnedNoRowError";
  }
}
