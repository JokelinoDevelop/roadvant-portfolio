import { SetMetadata } from "@nestjs/common";

export const ALLOWED_WHILE_DELETION_SCHEDULED = "allowedWhileDeletionScheduled";

/**
 * Lets a write through while the organization is scheduled for deletion:
 * only exporting its data and cancelling the deletion.
 */
export function AllowedWhileDeletionScheduled() {
  return SetMetadata(ALLOWED_WHILE_DELETION_SCHEDULED, true);
}
