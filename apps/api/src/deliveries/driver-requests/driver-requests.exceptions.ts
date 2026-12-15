import {
  BadRequestException,
  ConflictException,
  GoneException,
  NotFoundException,
} from "@nestjs/common";

export class DriverRequestNotFoundException extends NotFoundException {
  constructor() {
    super("Driver request not found");
  }
}

/** The request lapsed before the driver decided; brokers must send a new one. */
export class DriverRequestExpiredException extends GoneException {
  constructor() {
    super("Driver request expired");
  }
}

export class DriverRequestExpiryNotInFutureException extends BadRequestException {
  constructor() {
    super("Request expiry must be at least a minute in the future");
  }
}

export class DriverRequestNoLongerPendingException extends ConflictException {
  constructor() {
    super("Driver request is no longer pending");
  }
}

export class ActiveDriverRequestExistsException extends ConflictException {
  constructor() {
    super("A driver request is already active for this delivery");
  }
}

export class DeliveryCannotBeAssignedException extends ConflictException {
  constructor() {
    super("Delivery cannot be assigned in its current state");
  }
}

export class DriverRequestForEmailAlreadyActiveException extends ConflictException {
  constructor() {
    super("A request to this email is already active");
  }
}

export class DriverRequestNoLongerActiveException extends ConflictException {
  constructor() {
    super("Driver request is no longer active");
  }
}

export class PendingDriverRequestRequiredException extends ConflictException {
  constructor() {
    super("Only a pending request can be retried");
  }
}

export class FailedEmailDispatchRequiredException extends ConflictException {
  constructor() {
    super("Only a failed email dispatch can be retried");
  }
}

export class DriverRequestInsertReturnedNoRowError extends Error {
  constructor() {
    super("Driver request insert returned no row");
    this.name = "DriverRequestInsertReturnedNoRowError";
  }
}

export class DeliveryNoLongerAwaitingDriverException extends ConflictException {
  constructor() {
    super("Delivery is no longer awaiting a driver");
  }
}

export class DeliveryStateChangedException extends ConflictException {
  constructor() {
    super("Delivery state changed; try again");
  }
}

/** Keep ownership failures generic so foreign and missing assignments look alike. */
export class DriverAssignmentNotFoundException extends NotFoundException {}

export class DriverAssignmentNotStartedException extends ConflictException {
  constructor() {
    super("Assignment must be started first");
  }
}

export class DriverAssignmentNotActionableException extends ConflictException {
  constructor() {
    super("Assignment is not actionable");
  }
}

/** A roster driver runs the load; offers go to them, not to a typed email. */
export class DeliveryRunByRosterDriverException extends ConflictException {
  constructor() {
    super(
      "This load is run by one of your drivers; pick a driver from your roster or remove the driver from the load"
    );
  }
}
