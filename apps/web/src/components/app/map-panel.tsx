import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

type MapPanelProps = {
  /** The map itself; it fills the panel. */
  children: ReactNode;
  /** Top left, e.g. the live indicator and a legend. */
  legend?: ReactNode;
  /** Top right, e.g. zoom buttons. */
  controls?: ReactNode;
  /** Under the map, e.g. "Updated 12s ago" and the layer switch. */
  footer?: ReactNode;
  /** A white card at the bottom, e.g. the selected load. */
  card?: ReactNode;
  /** A white card floating over the map's top left, under the legend. */
  overlay?: ReactNode;
  /** A quiet dashed note at the bottom instead, e.g. why the map is empty. */
  note?: ReactNode;
  className?: string;
};

/**
 * The dark navy frame every map sits in: chrome floats over the map, a
 * footer and an optional white card sit under it.
 */
export function MapPanel({
  children,
  legend,
  controls,
  footer,
  card,
  overlay,
  note,
  className,
}: MapPanelProps) {
  return (
    <section
      className={cn(
        // Its own layer, so the map never draws over a sticky bar above it.
        "bg-map shadow-card relative isolate flex flex-col overflow-hidden rounded-2xl border",
        className
      )}
    >
      <div className="relative min-h-0 flex-1">
        {children}
        {overlay ? (
          <div className="bg-card text-card-foreground shadow-dialog absolute top-16 left-3.5 z-10 w-96 max-w-[calc(100%-1.75rem)] rounded-xl p-4">
            {overlay}
          </div>
        ) : null}
        {legend || controls ? (
          <div className="pointer-events-none absolute inset-x-3.5 top-3.5 flex items-start justify-between gap-2.5 *:pointer-events-auto">
            {legend ? <MapPanelChip>{legend}</MapPanelChip> : <span />}
            {controls ? (
              <div className="flex flex-col gap-1.5">{controls}</div>
            ) : null}
          </div>
        ) : null}
      </div>
      {footer ? (
        <div className="text-map-muted flex items-center justify-between gap-2.5 px-3.5 pt-2 pb-3 text-xs">
          {footer}
        </div>
      ) : null}
      {note ? (
        <div className="text-map-foreground mx-3 mb-3 rounded-xl border border-dashed border-white/20 px-4 py-3.5 text-xs leading-relaxed [&_b]:block [&_b]:text-sm [&_b]:font-medium [&_b]:text-white">
          {note}
        </div>
      ) : null}
      {card ? (
        <div className="bg-card text-card-foreground shadow-dialog mx-3 mb-3 flex flex-col gap-3 rounded-xl p-4">
          {card}
        </div>
      ) : null}
    </section>
  );
}

/** The translucent chip that holds the legend. */
function MapPanelChip({ children }: { children: ReactNode }) {
  return (
    <div className="bg-map/80 text-map-foreground rounded-field flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 border border-white/16 px-3 py-2 text-xs backdrop-blur-[6px] [&_b]:font-medium [&_b]:text-white">
      {children}
    </div>
  );
}

type MapLegendDotProps = {
  /** A truck's time state, or a company zone's kind. */
  tone:
    | "on-time"
    | "late"
    | "stale"
    | "zone-yard"
    | "zone-rest-area"
    | "zone-restricted"
    | "zone-other";
};

const legendDotClasses: Record<MapLegendDotProps["tone"], string> = {
  "on-time": "bg-map-on-time",
  late: "bg-map-late",
  stale: "bg-map-stale",
  "zone-yard": "bg-map-zone-yard",
  "zone-rest-area": "bg-map-zone-rest-area",
  "zone-restricted": "bg-map-zone-restricted",
  "zone-other": "bg-map-zone-other",
};

/** A legend dot in the map's own brighter colours. */
export function MapLegendDot({ tone }: MapLegendDotProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-[7px] rounded-full",
        legendDotClasses[tone]
      )}
    />
  );
}

type MapPanelButtonProps = ComponentProps<"button"> & {
  /** Every map button is icon-only, so it needs a name. */
  "aria-label": string;
};

/** A 30px translucent button over the map, e.g. zoom in. */
export function MapPanelButton({ className, ...props }: MapPanelButtonProps) {
  return (
    <button
      className={cn(
        "focus-visible:ring-map-foreground/60 bg-map/85 hover:bg-map flex size-[30px] items-center justify-center rounded-md border border-white/30 text-white transition-colors outline-none focus-visible:ring-2 [&_svg]:size-4",
        className
      )}
      type="button"
      {...props}
    />
  );
}

type MapPanelLayersProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onValueChange: (value: T) => void;
  "aria-label": string;
};

/** The layer switch in the map's footer: Trucks, Stops, Zones. */
export function MapPanelLayers<T extends string>({
  options,
  value,
  onValueChange,
  "aria-label": ariaLabel,
}: MapPanelLayersProps<T>) {
  return (
    <ToggleGroupPrimitive
      aria-label={ariaLabel}
      className="inline-flex gap-0.5 rounded-md border border-white/12 bg-white/8 p-0.5"
      onValueChange={(next) => {
        const [picked] = next;

        if (picked) {
          onValueChange(picked as T);
        }
      }}
      value={[value]}
    >
      {options.map((option) => (
        <TogglePrimitive
          className="text-map-foreground focus-visible:ring-map-foreground/60 rounded-[6px] px-2.5 py-[3px] text-xs font-medium outline-none hover:text-white focus-visible:ring-2 aria-pressed:bg-white/16 aria-pressed:text-white"
          key={option.value}
          value={option.value}
        >
          {option.label}
        </TogglePrimitive>
      ))}
    </ToggleGroupPrimitive>
  );
}
