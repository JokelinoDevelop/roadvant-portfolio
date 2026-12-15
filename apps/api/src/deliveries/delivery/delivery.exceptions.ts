import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";

const LOAD_NUMBER_TAKEN = "A delivery with this load number already exists";

/** Carries a `loadNumber` issue so forms can show it on the field. */
export class DeliveryLoadNumberAlreadyExistsException extends ConflictException {
  constructor() {
    super({
      errors: [{ message: LOAD_NUMBER_TAKEN, path: ["loadNumber"] }],
      message: LOAD_NUMBER_TAKEN,
    });
  }
}

export class DeliveryNotFoundException extends NotFoundException {
  constructor() {
    super("Delivery not found");
  }
}

export class TerminalDeliveryCannotBeEditedException extends ConflictException {
  constructor() {
    super("Terminal deliveries cannot be edited");
  }
}

export class InvalidAttentionSnoozeException extends BadRequestException {
  constructor() {
    super("A load can be snoozed until a later time within a week");
  }
}

export class DeliveryCannotBeCompletedException extends ConflictException {
  constructor() {
    super("Delivery cannot be completed in its current state");
  }
}

export class DeliveryStopsMustBeDepartedException extends ConflictException {
  constructor() {
    super("Every current stop must have a departure before completion");
  }
}

export class DeliveryAlreadyTerminalException extends ConflictException {
  constructor() {
    super("Delivery is already terminal");
  }
}

export class DeliveryNotReadyForDriverRequestException extends ConflictException {}

/** Raised when an insert succeeds without returning the inserted delivery. */
export class DeliveryInsertReturnedNoRowError extends Error {
  constructor() {
    super("Delivery insert returned no row");
    this.name = "DeliveryInsertReturnedNoRowError";
  }
}

export class DeliveryAssignmentChangedException extends ConflictException {
  constructor() {
    super("Delivery assignment changed; retry the command");
  }
}

/** Internal guards against bypassing the shared delivery lock transaction. */
export class DeliveryOutermostTransactionRequiredError extends Error {
  constructor() {
    super("Delivery mutations require an outermost transaction");
    this.name = "DeliveryOutermostTransactionRequiredError";
  }
}

export class DeliveryLifecycleTransactionRequiredError extends Error {
  constructor() {
    super("Delivery lifecycle commands require a transaction");
    this.name = "DeliveryLifecycleTransactionRequiredError";
  }
}

/** A driver already accepted, so the carrier who employs them is settled. */
export class DeliveryCarrierLockedByAssignmentException extends ConflictException {
  constructor() {
    super(
      "The carrier cannot change after a driver accepted the load; revoke the assignment first"
    );
  }
}

/** The pending offer went to the current carrier's driver; changing carrier must not orphan it silently. */
export class DeliveryCarrierChangeRequiresRevokeException extends ConflictException {
  constructor() {
    super("Revoke the pending driver request before changing the carrier");
  }
}

/** The driver's account is being deleted; nothing new may be assigned to it. */
export class DriverAccountDeletedException extends ConflictException {
  constructor() {
    super("This driver's account has been deleted.");
  }
}

/** A load is brokered to a carrier or run by an own driver, never both. */
export class DeliveryAssigneeConflictException extends ConflictException {
  constructor() {
    super(
      "A delivery is brokered to a carrier or run by your own driver, not both; remove the carrier first"
    );
  }
}

export class DeliveryRosterDriverLockedByAssignmentException extends ConflictException {
  constructor() {
    super(
      "The driver cannot change after they accepted the load; send the load to another driver instead"
    );
  }
}

/** The pending offer went to the load's driver; changing it here would orphan the offer. */
export class DeliveryRosterDriverChangeRequiresRevokeException extends ConflictException {
  constructor() {
    super(
      "Revoke the pending driver request before changing the driver, or send the load to another driver"
    );
  }
}
