import { ConflictException, NotFoundException } from "@nestjs/common";

export class CustomerNotFoundException extends NotFoundException {
  constructor() {
    super("Customer not found");
  }
}

export class CustomerArchivedException extends ConflictException {
  constructor() {
    super("Archived customers cannot be assigned to deliveries");
  }
}

/** Missing locations, another customer's and another tenant's look alike. */
export class CustomerLocationNotFoundException extends NotFoundException {
  constructor() {
    super("Customer location not found");
  }
}

export class CustomerLocationArchivedException extends ConflictException {
  constructor() {
    super("Archived customer locations cannot be picked for new stops");
  }
}

export class CustomerContactNotFoundException extends NotFoundException {
  constructor() {
    super("Customer contact not found");
  }
}

export class CustomerContactEmailAlreadyExistsException extends ConflictException {
  constructor() {
    super("This customer already has a contact with this email");
  }
}
