import { ConflictException, NotFoundException } from "@nestjs/common";

/** The one answer for unknown, malformed, expired and revoked public links. */
export class PublicTrackingLinkNotFoundException extends NotFoundException {
  constructor() {
    super("Tracking link not found");
  }
}

export class TrackingLinkNotFoundException extends NotFoundException {
  constructor() {
    super("Tracking link not found");
  }
}

export class TrackingLinkWindowClosedException extends ConflictException {
  constructor() {
    super("This delivery ended too long ago to share tracking");
  }
}
