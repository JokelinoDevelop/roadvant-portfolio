import { ConflictException } from "@nestjs/common";

/** The one error every write to a locked organization gets. */
export class OrganizationDeletionScheduledException extends ConflictException {
  constructor() {
    super(
      "This organization is scheduled for deletion, so it can't be changed. An owner can cancel the deletion in settings."
    );
  }
}
