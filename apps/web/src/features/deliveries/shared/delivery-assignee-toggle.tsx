import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

/** Who moves a load: a hired carrier, or one of the organization's own drivers. */
export type DeliveryAssignee = "carrier" | "own";

type DeliveryAssigneeToggleProps = {
  value: DeliveryAssignee;
  onValueChange: (value: DeliveryAssignee) => void;
  disabled?: boolean;
};

export function DeliveryAssigneeToggle({
  value,
  onValueChange,
  disabled,
}: DeliveryAssigneeToggleProps) {
  return (
    <ToggleGroup
      aria-label="Who moves the load"
      onValueChange={(values) => {
        const [next] = values;

        if (next === "carrier" || next === "own") {
          onValueChange(next);
        }
      }}
      size="sm"
      value={[value]}
      variant="segmented"
    >
      <ToggleGroupItem disabled={disabled} value="carrier">
        Carrier
      </ToggleGroupItem>
      <ToggleGroupItem disabled={disabled} value="own">
        Our driver
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

/** The side a saved load is on; a load with neither starts on carrier. */
export function deliveryAssigneeOf(values: {
  rosterDriverId: string;
}): DeliveryAssignee {
  return values.rosterDriverId ? "own" : "carrier";
}
