import { ConflictException, NotFoundException } from "@nestjs/common";

/** Missing accessorials and those of another delivery or organization look alike. */
export class AccessorialNotFoundException extends NotFoundException {
  constructor() {
    super("Accessorial not found");
  }
}

export class AccessorialActionNotAllowedException extends ConflictException {
  constructor(action: string, party: string, status: string) {
    super(
      `Cannot ${action.replace("_", " ")} a ${party} accessorial that is ${status}`
    );
  }
}

/** Minutes describe detention; a lumper charge is adjusted by amount. */
export class AccessorialMinutesNotApplicableException extends ConflictException {
  constructor() {
    super("Only detention can be adjusted by minutes");
  }
}

export class AccessorialWriteReturnedNoRowError extends Error {
  constructor() {
    super("Accessorial write returned no row");
    this.name = "AccessorialWriteReturnedNoRowError";
  }
}
