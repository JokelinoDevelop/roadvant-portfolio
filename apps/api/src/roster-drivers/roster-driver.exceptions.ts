import { ConflictException, NotFoundException } from "@nestjs/common";

/** Missing roster drivers and those of another organization look alike. */
export class RosterDriverNotFoundException extends NotFoundException {
  constructor() {
    super("Driver not found");
  }
}

export class RosterDriverEmailAlreadyExistsException extends ConflictException {
  constructor() {
    super("Another driver in this organization already has this email");
  }
}

export class RosterDriverArchivedException extends ConflictException {
  constructor() {
    super("Archived drivers cannot be assigned to deliveries");
  }
}

/** The load to rank drivers for is missing or another organization's. */
export class CandidatePickupDeliveryNotFoundException extends NotFoundException {
  constructor() {
    super("Delivery not found");
  }
}
