import type { Delivery } from "@/core/database/schemas";

import { holdsDriverAssignment } from "../driver-requests/driver-assignment.policy";

/**
 * Statuses whose chat accepts new messages. A completed or cancelled
 * delivery keeps its history readable, but its thread is read-only.
 */
export const OPEN_THREAD_STATUSES = [
  "draft",
  "awaiting_driver",
  "active",
] as const satisfies readonly Delivery["status"][];

export function isThreadOpen(status: Delivery["status"]) {
  return OPEN_THREAD_STATUSES.some((openStatus) => openStatus === status);
}

type DriverThreadAccess = {
  requestId: string;
  assignment: { state: string; matchedUserId: string | null };
  delivery: {
    status: Delivery["status"];
    cancelledAssignmentId: string | null;
  };
};

/**
 * Whether `driverId` may read the chat through this assignment: while they
 * hold it, or after cancelling the delivery revoked it. Any other revoked,
 * released or replaced assignment loses the chat. Sending also needs an open
 * thread, so a cancelled delivery's driver reads but cannot write.
 */
export function canDriverReadThread(
  driverId: string,
  { requestId, assignment, delivery }: DriverThreadAccess
) {
  if (holdsDriverAssignment(driverId, assignment, delivery.status)) {
    return true;
  }

  return (
    delivery.status === "cancelled" &&
    delivery.cancelledAssignmentId === requestId &&
    assignment.matchedUserId === driverId
  );
}
