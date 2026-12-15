import { BadRequestException } from "@nestjs/common";

export class OutlineCrossesItselfException extends BadRequestException {
  constructor() {
    super("The outline crosses itself");
  }
}

export class OutlineTooLargeException extends BadRequestException {
  constructor() {
    super("The outline is too large for a facility");
  }
}

export class OutlineFarFromPlaceException extends BadRequestException {
  constructor() {
    super("The outline must contain the address or lie close to it");
  }
}
