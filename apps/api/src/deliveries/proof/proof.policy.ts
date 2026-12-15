import type { StoredObject } from "@/core/storage/object-storage";

import { holdsDriverAssignment } from "../driver-requests/driver-assignment.policy";

type DriverAssignment = Parameters<typeof holdsDriverAssignment>[1];

/**
 * Whether `driverId` may add proof under this assignment. Proof is accepted
 * after completion too: drivers often finish a load without signal, and their
 * queued uploads must still land. A released or replaced assignment can no
 * longer add proof.
 */
export function canDriverAddProof(
  driverId: string,
  assignment: DriverAssignment,
  deliveryStatus: string
) {
  return holdsDriverAssignment(driverId, assignment, deliveryStatus);
}

export type StoredObjectCheck = "match" | "missing" | "mismatch";

/** Whether storage holds exactly the object the driver declared before uploading. */
export function checkStoredObject(
  declared: { byteSize: number; contentType: string },
  stored: StoredObject | undefined
): StoredObjectCheck {
  if (!stored) {
    return "missing";
  }

  return stored.byteSize === declared.byteSize &&
    stored.contentType === declared.contentType
    ? "match"
    : "mismatch";
}
