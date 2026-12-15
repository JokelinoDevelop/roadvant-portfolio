import type {
  Delivery,
  DeliveryStop as DeliveryStopRow,
  DriverRequest,
  RequestEmailDispatch,
} from "@/core/database/schemas";

export type DeliveryStopPolicyInput = Pick<
  DeliveryStopRow,
  | "type"
  | "locationName"
  | "street"
  | "city"
  | "country"
  | "appointmentStart"
  | "appointmentEnd"
  | "departedAt"
>;

/** Complete read snapshot used to compose available detail actions. */
export type DeliveryActionContext = {
  status: Delivery["status"];
  stops: readonly DeliveryStopPolicyInput[];
  request: {
    state: DriverRequest["state"];
    emailStatus: RequestEmailDispatch["status"] | null;
    /** A pending request past its expiry; it can no longer be decided. */
    expired: boolean;
  } | null;
};

export type DeliveryReadinessIssue =
  | "A driver request requires at least one pickup and one drop-off"
  | "Every stop needs a location name, street, city, and country"
  | "Appointment end must be after appointment start";
