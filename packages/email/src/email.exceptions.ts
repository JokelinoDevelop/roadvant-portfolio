export class CancellationMailNotAcceptedError extends Error {
  constructor() {
    super("SMTP did not accept cancellation email");
    this.name = "CancellationMailNotAcceptedError";
  }
}

export class TrackingLinkMailNotAcceptedError extends Error {
  constructor() {
    super("SMTP did not accept tracking link email");
    this.name = "TrackingLinkMailNotAcceptedError";
  }
}

export class NotificationMailNotAcceptedError extends Error {
  constructor() {
    super("SMTP did not accept notification email");
    this.name = "NotificationMailNotAcceptedError";
  }
}

export class ApproachingStopMailNotAcceptedError extends Error {
  constructor() {
    super("SMTP did not accept the approach email recipient");
    this.name = "ApproachingStopMailNotAcceptedError";
  }
}

export class CustomerDelayMailNotAcceptedError extends Error {
  constructor() {
    super("SMTP did not accept the delay notice recipient");
    this.name = "CustomerDelayMailNotAcceptedError";
  }
}
