import { BadRequestException, NotFoundException } from "@nestjs/common";

/** Another user's or organization's notification looks missing too. */
export class NotificationNotFoundException extends NotFoundException {
  constructor() {
    super("Notification not found");
  }
}

/** A cursor must name one of the reader's notifications, or paging would silently end. */
export class NotificationsCursorInvalidException extends BadRequestException {
  constructor() {
    super("The cursor does not belong to these notifications");
  }
}
