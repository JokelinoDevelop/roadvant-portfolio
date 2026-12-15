import { ConflictException, NotFoundException } from "@nestjs/common";

/** Another organization's zone looks missing. */
export class ZoneNotFoundException extends NotFoundException {
  constructor() {
    super("Zone not found");
  }
}

export class ZoneLimitReachedException extends ConflictException {
  constructor(limit: number) {
    super(`An organization can have at most ${limit} active zones`);
  }
}
