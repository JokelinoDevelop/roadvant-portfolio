import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  SlidersHorizontal,
} from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

export type SortDirection = "asc" | "desc";

/** Where the trigger sits: a list's toolbar, or a page header beside its main action. */
export type MenuTriggerAppearance = "toolbar" | "header";

export const menuTriggerClassNames: Record<MenuTriggerAppearance, string> = {
  toolbar: "text-muted-foreground hover:text-foreground",
  header: "",
};

export type DisplayOrdering<TField extends string> = {
  fields: { value: TField; label: string }[];
  field: TField;
  direction: SortDirection;
  /** The caller may give a newly picked field its natural direction. */
  onChange: (field: TField, direction: SortDirection) => void;
  /** How the current direction reads, e.g. "Newest first". */
  directionLabel: (field: TField, direction: SortDirection) => string;
  /** A line under the ordering, e.g. where blank values go. */
  hint?: ReactNode;
  /** The current field reads one way only, so there is no direction to flip. */
  fixedDirection?: boolean;
};

export type DisplayProperty = {
  id: string;
  label: string;
  visible: boolean;
  onToggle: () => void;
};

export type DisplayDensity = {
  value: "comfortable" | "compact";
  onChange: (value: "comfortable" | "compact") => void;
};

type DisplayMenuProps<TField extends string> = {
  density: DisplayDensity;
  ordering?: DisplayOrdering<TField>;
  /** Which columns the list shows, as toggle chips. */
  properties?: DisplayProperty[];
  /** Whether everything is as the list starts; a dot marks it otherwise. */
  isDefault: boolean;
  /** Returns to the list's defaults; offered only when something changed. */
  onReset?: () => void;
  appearance?: MenuTriggerAppearance;
};

/**
 * Linear-style Display button: how the list is ordered and which properties
 * it shows, in one popover. Every list uses this for its ordering and columns.
 */
export function DisplayMenu<TField extends string>({
  ordering,
  properties,
  density,
  isDefault: defaultOptions,
  onReset,
  appearance = "toolbar",
}: DisplayMenuProps<TField>) {
  const isDefault = defaultOptions && density.value === "comfortable";

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            aria-label={displayLabel(ordering)}
            className={cn("relative", menuTriggerClassNames[appearance])}
            size={appearance === "header" ? "default" : "sm"}
            variant={appearance === "header" ? "outline" : "ghost"}
          />
        }
      >
        <SlidersHorizontal aria-hidden="true" />
        <span className="hidden sm:inline">Display</span>
        {isDefault ? null : (
          <span
            aria-hidden="true"
            className="bg-primary-text absolute top-1 right-1 size-1.5 rounded-full"
          />
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 max-w-[calc(100vw-2rem)] gap-0 p-0"
      >
        {ordering ? <OrderingSection ordering={ordering} /> : null}
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 p-3",
            ordering && "border-t"
          )}
        >
          <span className="text-muted-foreground">Density</span>
          <ToggleGroup
            aria-label="Row density"
            onValueChange={([value]) => {
              if (value === "comfortable" || value === "compact") {
                density.onChange(value);
              }
            }}
            value={[density.value]}
            variant="segmented"
          >
            <ToggleGroupItem value="comfortable">Comfortable</ToggleGroupItem>
            <ToggleGroupItem value="compact">Compact</ToggleGroupItem>
          </ToggleGroup>
        </div>
        {properties && properties.length > 0 ? (
          <PropertiesSection className="border-t" properties={properties} />
        ) : null}
        {isDefault || !onReset ? null : (
          <div className="flex justify-end border-t px-2.5 py-2">
            <Button
              onClick={() => {
                density.onChange("comfortable");
                if (!defaultOptions) {
                  onReset();
                }
              }}
              size="xs"
              variant="ghost"
            >
              Reset to default
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

function displayLabel<TField extends string>(
  ordering: DisplayOrdering<TField> | undefined
) {
  if (!ordering) {
    return "Display options";
  }

  const label = ordering.fields.find(
    ({ value }) => value === ordering.field
  )?.label;

  return `Display options, ordered by ${label?.toLowerCase()}, ${ordering
    .directionLabel(ordering.field, ordering.direction)
    .toLowerCase()}`;
}

function OrderingSection<TField extends string>({
  ordering,
}: {
  ordering: DisplayOrdering<TField>;
}) {
  const {
    fields,
    field,
    direction,
    onChange,
    directionLabel,
    hint,
    fixedDirection = false,
  } = ordering;

  const opposite = direction === "asc" ? "desc" : "asc";
  const current = fields.find(({ value }) => value === field);

  return (
    <div className="grid gap-1 p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground">Ordering</span>
        <div className="flex items-center gap-1">
          <Select
            onValueChange={(next) => {
              const nextField = fields.find(({ value }) => value === next);

              if (nextField) {
                onChange(nextField.value, direction);
              }
            }}
            value={field}
          >
            <SelectTrigger aria-label="Order by" className="w-40" size="sm">
              <SelectValue>{current?.label}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {fields.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {fixedDirection ? null : (
            <Button
              aria-label={`Ordering direction: ${directionLabel(field, direction)}. Switch to ${directionLabel(field, opposite).toLowerCase()}`}
              onClick={() => onChange(field, opposite)}
              size="icon-sm"
              variant="outline"
            >
              {direction === "asc" ? (
                <ArrowUpNarrowWide aria-hidden="true" />
              ) : (
                <ArrowDownWideNarrow aria-hidden="true" />
              )}
            </Button>
          )}
        </div>
      </div>
      <p className="text-subtle-foreground text-xs">
        {directionLabel(field, direction)}
        {hint ? <> · {hint}</> : null}
      </p>
    </div>
  );
}

type PropertiesSectionProps = {
  properties: DisplayProperty[];
  className?: string;
};

function PropertiesSection({ properties, className }: PropertiesSectionProps) {
  return (
    <div className={cn("grid gap-2 p-3", className)}>
      <span className="text-muted-foreground">Display properties</span>
      <div className="flex flex-wrap gap-1.5">
        {properties.map((property) => (
          <button
            aria-pressed={property.visible}
            className={cn(
              "focus-visible:outline-ring h-6 rounded-full border px-2.5 text-xs transition-colors focus-visible:outline-2",
              property.visible
                ? "bg-muted text-foreground"
                : "text-subtle-foreground hover:text-foreground"
            )}
            key={property.id}
            onClick={property.onToggle}
            type="button"
          >
            {property.label}
          </button>
        ))}
      </div>
    </div>
  );
}
