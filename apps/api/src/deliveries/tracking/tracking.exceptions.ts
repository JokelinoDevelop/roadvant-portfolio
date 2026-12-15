import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";

/** Keep ownership failures generic so foreign and missing sessions look alike. */
export class TrackingSessionNotFoundException extends NotFoundException {}

export class TrackingSessionConflictException extends ConflictException {
  constructor() {
    super("Tracking session conflicts with an existing session");
  }
}

export class InvalidTrackingStopCommandException extends BadRequestException {
  constructor() {
    super("Invalid tracking stop command");
  }
}

export class DriverAlreadyTrackingException extends ConflictException {
  constructor() {
    super("Driver already has an open tracking session");
  }
}

export class TrackingSessionIdUnavailableException extends ConflictException {
  constructor() {
    super("Session UUID is unavailable");
  }
}

export class TrackingStopInstallationMismatchException extends ConflictException {
  constructor() {
    super("Stop requires the originating installation");
  }
}

export class TrackingUploadInstallationMismatchException extends ConflictException {
  constructor() {
    super("Upload requires the originating installation");
  }
}

export class TrackingStopOutsideTimeBoundsException extends BadRequestException {
  constructor() {
    super("Local stop is outside the session time bounds");
  }
}

export class TrackingCommandIdentityConflictException extends ConflictException {
  constructor() {
    super("Command UUID was used for another operation or payload");
  }
}

export class TrackingCommandOutcomeMissingException extends ConflictException {
  constructor() {
    super("Command has no completed outcome");
  }
}

/** Internal transaction and persistence faults remain server errors. */
export class TrackingCommandTransactionRequiredError extends Error {
  constructor() {
    super("Command identity and work require one transaction");
    this.name = "TrackingCommandTransactionRequiredError";
  }
}

export class TrackingSessionUpdateReturnedNoRowError extends Error {
  constructor() {
    super("Tracking session update returned no row");
    this.name = "TrackingSessionUpdateReturnedNoRowError";
  }
}

export class TrackingSessionInsertReturnedNoRowError extends Error {
  constructor() {
    super("Tracking session insert returned no row");
    this.name = "TrackingSessionInsertReturnedNoRowError";
  }
}
