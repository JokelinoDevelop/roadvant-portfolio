import type { DeliveryDetailResponseInput } from "./dto/delivery-read.dto";

/** Internal snapshot; eligibleActions are based on state, not actor permission. */
export type DeliveryDetailSnapshot = Omit<
  DeliveryDetailResponseInput,
  "allowedActions"
> & {
  eligibleActions: DeliveryDetailResponseInput["allowedActions"];
};
