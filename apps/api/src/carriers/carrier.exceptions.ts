import { ConflictException, NotFoundException } from "@nestjs/common";

/** Missing carriers and those of another organization look alike. */
export class CarrierNotFoundException extends NotFoundException {
  constructor() {
    super("Carrier not found");
  }
}

export class CarrierNumberAlreadyExistsException extends ConflictException {
  constructor(number: "MC" | "DOT") {
    super(
      `Another carrier in this organization already has this ${number} number`
    );
  }
}

export class CarrierArchivedException extends ConflictException {
  constructor() {
    super("Archived carriers cannot be assigned to deliveries");
  }
}

export class CarrierBlockedException extends ConflictException {
  constructor() {
    super("Blocked carriers cannot be assigned to deliveries");
  }
}

export class CarrierDriverNotFoundException extends NotFoundException {
  constructor() {
    super("Carrier driver not found");
  }
}

export class CarrierDriverEmailAlreadyExistsException extends ConflictException {
  constructor() {
    super("This carrier already has a driver with this email");
  }
}
