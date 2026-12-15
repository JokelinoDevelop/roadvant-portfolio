import { BadRequestException, ConflictException } from "@nestjs/common";

/** The typed name must match, so nobody deletes the wrong organization. */
export class OrganizationNameMismatchException extends BadRequestException {
  constructor() {
    super("Type the organization's name exactly to confirm.");
  }
}

export class OrganizationDeletionAlreadyScheduledException extends ConflictException {
  constructor() {
    super("This organization is already scheduled for deletion.");
  }
}

export class OrganizationDeletionNotScheduledException extends ConflictException {
  constructor() {
    super("This organization is not scheduled for deletion.");
  }
}

/** A driver request changed while it was withdrawn; trying again settles it. */
export class OrganizationRequestsNotWithdrawnException extends ConflictException {
  constructor() {
    super("Some delivery requests could not be withdrawn. Try again.");
  }
}
