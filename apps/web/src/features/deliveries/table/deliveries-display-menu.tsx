import { DisplayMenu } from "@/components/app/display-menu";
import type {
  DisplayDensity,
  MenuTriggerAppearance,
} from "@/components/app/display-menu";

import type {
  DeliverySort,
  DeliverySortField,
} from "../shared/delivery-list-sort";
import {
  deliverySortDirectionLabels,
  deliverySortFieldLabels,
  parseDeliverySort,
  toDeliverySort,
} from "../shared/delivery-list-sort";

const sortFields: DeliverySortField[] = ["urgency", "appointment", "updated"];

/** A newly picked field starts the way it is usually read. */
const naturalDirection = {
  appointment: "asc",
  updated: "desc",
  urgency: "asc",
} as const satisfies Record<DeliverySortField, "asc" | "desc">;

type DeliveriesDisplayMenuProps = {
  density: DisplayDensity;
  /** Closed loads have no next stop and nothing urgent to order by. */
  allowAppointment: boolean;
  /** The ordering in effect, chosen or the view's default. */
  value: DeliverySort;
  /** The view's own ordering, which Reset returns to. */
  defaultValue: DeliverySort;
  /** Called with no ordering to return to the view's default. */
  onValueChange: (sort?: DeliverySort) => void;
  appearance?: MenuTriggerAppearance;
};

/** The delivery list's Display menu: what it is ordered by, and which way. */
export function DeliveriesDisplayMenu({
  density,
  allowAppointment,
  value,
  defaultValue,
  onValueChange,
  appearance,
}: DeliveriesDisplayMenuProps) {
  const { field, direction } = parseDeliverySort(value);

  const fields = sortFields
    .filter((item) => allowAppointment || item === "updated")
    .map((item) => ({ label: deliverySortFieldLabels[item], value: item }));

  return (
    <DisplayMenu
      density={density}
      appearance={appearance}
      isDefault={value === defaultValue}
      onReset={() => onValueChange()}
      ordering={{
        direction,
        directionLabel: (item, way) => deliverySortDirectionLabels[item][way],
        field,
        fields,
        fixedDirection: field === "urgency",
        hint: field === "appointment" ? "unscheduled last" : undefined,
        onChange: (nextField, nextDirection) => {
          const next = toDeliverySort(
            nextField,
            nextField === field ? nextDirection : naturalDirection[nextField]
          );

          // The default stays out of the URL, so the view can keep choosing it.
          onValueChange(next === defaultValue ? undefined : next);
        },
      }}
    />
  );
}
