import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";

/** Deleting would leave an organization without its owner. */
export class AccountOwnsOrganizationException extends ConflictException {
  constructor(organizationNames: string[]) {
    super(
      `Transfer ownership of ${organizationNames.join(", ")} or delete it before deleting your account.`
    );
  }
}

/** Deleting would strand a load the driver is carrying. */
export class AccountHasDeliveryInProgressException extends ConflictException {
  constructor(loadNumbers: string[]) {
    super(
      `Finish delivery ${loadNumbers.join(", ")} or ask your broker to reassign it before deleting your account.`
    );
  }
}

/** The account is already being deleted, or does not exist. */
export class AccountNotDeletableException extends NotFoundException {
  constructor() {
    super("Account not found");
  }
}

/** A request changed while deletion withdrew it; trying again settles it. */
export class AccountRequestsNotWithdrawnException extends ConflictException {
  constructor() {
    super("Some delivery requests could not be withdrawn. Try again.");
  }
}

/** Admins delete only accounts their role manages, and never their own. */
export class AccountDeletionForbiddenException extends ForbiddenException {
  constructor() {
    super("You cannot delete this account");
  }
}
