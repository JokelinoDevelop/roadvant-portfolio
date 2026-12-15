import { ConflictException, NotFoundException } from "@nestjs/common";

/** One export is prepared at a time per organization. */
export class OrganizationExportInProgressException extends ConflictException {
  constructor() {
    super("An export is already being prepared.");
  }
}

/** Another organization's export, or one gone or not ready, looks missing. */
export class OrganizationExportNotFoundException extends NotFoundException {
  constructor() {
    super("Export not found");
  }
}
