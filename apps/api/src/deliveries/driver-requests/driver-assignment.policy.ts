type DriverAssignment = {
  state: string;
  matchedUserId: string | null;
};

/**
 * Whether `driverId` holds this assignment on a delivery they can still open:
 * their accepted request on an active or completed delivery. A revoked,
 * released or reassigned assignment no longer counts, so its driver loses
 * access as soon as the request changes. Driver proof and chat share it.
 */
export function holdsDriverAssignment(
  driverId: string,
  assignment: DriverAssignment,
  deliveryStatus: string
) {
  return (
    assignment.matchedUserId === driverId &&
    assignment.state === "accepted" &&
    (deliveryStatus === "active" || deliveryStatus === "completed")
  );
}
