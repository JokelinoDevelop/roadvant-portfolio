import { Toggle } from "@/components/ui/toggle";

type ZonesLegendToggleProps = {
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
};

/** A legend entry that shows or hides the company's zones on a map. */
export function ZonesLegendToggle({
  pressed,
  onPressedChange,
}: ZonesLegendToggleProps) {
  return (
    <Toggle
      aria-label="Show company zones"
      onPressedChange={onPressedChange}
      pressed={pressed}
      size="sm"
    >
      <span
        aria-hidden="true"
        className="border-muted-foreground size-2.5 rounded-xs border border-dashed"
      />
      Zones
    </Toggle>
  );
}
