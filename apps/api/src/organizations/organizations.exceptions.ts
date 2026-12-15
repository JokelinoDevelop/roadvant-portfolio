import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";

export class AlreadyInOrganizationException extends ConflictException {
  constructor() {
    super("You already belong to an organization.");
  }
}

/** Opening an organization needs an email address the user has proven they own. */
export class EmailNotVerifiedException extends ForbiddenException {
  constructor() {
    super("Verify your email address before creating an organization.");
  }
}

/**
 * No pending invitation has this id: it never existed, was accepted or
 * canceled, or has expired. The cases are not told apart.
 */
export class InvitationNotFoundException extends NotFoundException {
  constructor() {
    super("This invitation is no longer valid.");
  }
}

export class OrganizationNotFoundException extends NotFoundException {
  constructor() {
    super("Organization not found");
  }
}

/** Every slug tried for a new organization was taken, the random one included. */
export class OrganizationSlugUnavailableError extends Error {
  constructor() {
    super("No free slug was found for the new organization");
    this.name = "OrganizationSlugUnavailableError";
  }
}
