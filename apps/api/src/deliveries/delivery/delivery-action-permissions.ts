import type { MemberPermissions } from "@/auth/member-permissions";
import type { OrganizationPermissionRequirement } from "@/auth/permissions.decorator";

import { DeliveryAction } from "./delivery-action.types";

/** The permission each delivery action's endpoint requires. */
const deliveryActionPermission = {
  [DeliveryAction.Edit]: { delivery: ["update"] },
  [DeliveryAction.ReplaceStops]: { delivery: ["update"] },
  [DeliveryAction.Cancel]: { delivery: ["cancel"] },
  [DeliveryAction.SendRequest]: { delivery: ["assign"] },
  [DeliveryAction.RevokeRequest]: { delivery: ["assign"] },
  [DeliveryAction.RetryEmail]: { delivery: ["assign"] },
  [DeliveryAction.Complete]: { delivery: ["update"] },
  [DeliveryAction.RecordStopProgress]: { delivery: ["update"] },
} satisfies Record<DeliveryAction, OrganizationPermissionRequirement>;

/** The state-eligible actions this member may also take. */
export function allowedDeliveryActions(
  eligibleActions: readonly DeliveryAction[],
  can: MemberPermissions
): DeliveryAction[] {
  return eligibleActions.filter((action) =>
    can(deliveryActionPermission[action])
  );
}
