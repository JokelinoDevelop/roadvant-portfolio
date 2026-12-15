import type { DeliveryDetail } from "../deliveries.types";

type DriverRequest = Pick<
  NonNullable<DeliveryDetail["currentRequest"]>,
  "driverName" | "email"
>;

/**
 * Who a driver request went to: their account name once they have one, else
 * the name the dispatcher gave them on the roster, and only then the email.
 * A driver who has not accepted an invitation yet has no account name.
 */
export function requestDriverName(
  request: DriverRequest,
  rosterDriver: DeliveryDetail["rosterDriver"]
) {
  return request.driverName ?? rosterDriver?.name ?? request.email;
}
