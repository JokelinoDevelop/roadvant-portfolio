import { CalendarRange, List, Map as MapIcon } from "lucide-react";
import type { ReactNode } from "react";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export type ListLayout = "list" | "map";

/** The dispatch board also lays its loads out by day and driver. */
export type BoardLayout = ListLayout | "schedule";

const layoutOptions: Record<BoardLayout, { label: string; icon: ReactNode }> = {
  list: { icon: <List aria-hidden="true" />, label: "List" },
  map: { icon: <MapIcon aria-hidden="true" />, label: "Map" },
  schedule: { icon: <CalendarRange aria-hidden="true" />, label: "Schedule" },
};

const listAndMap = ["list", "map"] as const;

type LayoutSwitchProps<TLayout extends BoardLayout> = {
  value: TLayout;
  onValueChange: (layout: TLayout) => void;
  /** The layouts offered, in order; List and Map unless said otherwise. */
  layouts?: readonly TLayout[];
};

/** List ↔ Map, kept in the URL so the choice survives opening a record. */
export function LayoutSwitch<TLayout extends BoardLayout = ListLayout>({
  value,
  onValueChange,
  // SAFETY: the default applies only when `TLayout` is left at `ListLayout`.
  layouts = listAndMap as readonly BoardLayout[] as readonly TLayout[],
}: LayoutSwitchProps<TLayout>) {
  return (
    <ToggleGroup
      aria-label="Layout"
      onValueChange={(values) => {
        const layout = layouts.find((option) => option === values[0]);

        if (layout) {
          onValueChange(layout);
        }
      }}
      value={[value]}
      variant="segmented"
    >
      {layouts.map((layout) => (
        <ToggleGroupItem key={layout} value={layout}>
          {layoutOptions[layout].icon}
          {layoutOptions[layout].label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
