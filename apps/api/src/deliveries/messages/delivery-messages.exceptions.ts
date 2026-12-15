import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";

/** Completed and cancelled deliveries keep their chat history read-only. */
export class DeliveryChatClosedException extends ConflictException {
  constructor() {
    super("This delivery is closed, so its chat is read-only");
  }
}

/** A cursor must name a message of the same thread, or paging would silently end. */
export class DeliveryMessagesCursorInvalidException extends BadRequestException {
  constructor() {
    super("The cursor does not belong to this conversation");
  }
}

export class DeliveryMessageNotFoundException extends NotFoundException {
  constructor() {
    super("Message not found");
  }
}

/** An insert that returns no row is a server fault, never a client error. */
export class DeliveryMessageInsertReturnedNoRowError extends Error {
  constructor() {
    super("Inserting a delivery message returned no row");
    this.name = "DeliveryMessageInsertReturnedNoRowError";
  }
}
