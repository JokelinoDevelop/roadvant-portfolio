import { ClientOnly } from "@tanstack/react-router";
import { X } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import { ErrorBoundary } from "react-error-boundary";

import { MapLegendDot, MapPanel } from "@/components/app/map-panel";
import { Button } from "@/components/ui/button";
import { useResolvedTheme } from "@/lib/theme/use-resolved-theme";

import type { RosterDriverOnMap } from "../roster-drivers.types";
import { RosterDriverStatusChip } from "../shared/roster-driver-availability";
import { isPlacedRosterDriver } from "../shared/roster-driver-location";
import { RosterDriverMapCard } from "./roster-driver-map-card";

// MapLibre needs WebGL and `window`: browser only, on demand.
const RosterDriversMap = lazy(() => import("./roster-drivers-map.client"));

const NO_DRIVERS: RosterDriverOnMap[] = [];

type RosterDriversMapPanelProps = {
  /** The drivers listed beside the map; undefined until they are known. */
  drivers: readonly RosterDriverOnMap[] | undefined;
  selectedId: string | null;
  onSelect: (driverId: string | null) => void;
  /** The driver last picked in the list, for the map to go to. */
  focus: { driverId: string } | null;
  /** The driver pointed at in the list or on the map. */
  pointedId: string | null;
  onPoint: (driverId: string | null) => void;
  className?: string;
};

/**
 * The roster's map: each listed driver where they are, as far as it is
 * known. Choosing a pin opens that driver's card over the map.
 */
export function RosterDriversMapPanel({
  drivers = NO_DRIVERS,
  selectedId,
  onSelect,
  focus,
  pointedId,
  onPoint,
  className,
}: RosterDriversMapPanelProps) {
  const theme = useResolvedTheme();

  // Drivers sharing one pin that no zoom parts, listed to choose from.
  const [groupIds, setGroupIds] = useState<readonly string[] | null>(null);

  // Stable between renders: the map redraws its pins when these change, and
  // a pin redrawn under the pointer would lose its click.
  const placed = useMemo(() => drivers.filter(isPlacedRosterDriver), [drivers]);
  const selected = drivers.find((driver) => driver.id === selectedId);
  // Drivers the map cannot draw: no truck reporting, recent drop or home base.
  const unplaced = drivers.length - placed.length;

  const group =
    selected || !groupIds
      ? []
      : drivers.filter((driver) => groupIds.includes(driver.id));

  const placeholder = <div className="h-full w-full" />;

  function overlay() {
    if (selected) {
      return (
        <RosterDriverMapCard driver={selected} onClose={() => onSelect(null)} />
      );
    }

    return group.length > 0 ? (
      <DriverGroup
        drivers={group}
        onClose={() => setGroupIds(null)}
        onSelect={onSelect}
      />
    ) : null;
  }

  return (
    <MapPanel
      className={className}
      footer={
        unplaced > 0 ? (
          <span>
            {unplaced === 1
              ? "1 driver has no known location"
              : `${unplaced} drivers have no known location`}
          </span>
        ) : null
      }
      legend={<MapLegend count={placed.length} />}
      overlay={overlay()}
    >
      <div className="absolute inset-0">
        <ClientOnly fallback={placeholder}>
          <ErrorBoundary fallback={placeholder}>
            <Suspense fallback={placeholder}>
              <RosterDriversMap
                key={theme}
                drivers={placed}
                focus={focus}
                highlightedId={pointedId}
                onHighlight={onPoint}
                onSelect={onSelect}
                onSelectGroup={(ids) => {
                  onSelect(null);
                  setGroupIds(ids);
                }}
                selectedId={selectedId}
              />
            </Suspense>
          </ErrorBoundary>
        </ClientOnly>
      </div>
    </MapPanel>
  );
}

type DriverGroupProps = {
  drivers: readonly RosterDriverOnMap[];
  onSelect: (driverId: string) => void;
  onClose: () => void;
};

/** The drivers behind one shared pin, to pick one from. */
function DriverGroup({ drivers, onSelect, onClose }: DriverGroupProps) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold">
          {drivers.length} drivers here
        </h3>
        <Button
          aria-label="Close the list of drivers here"
          onClick={onClose}
          size="icon-sm"
          variant="ghost"
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <ul className="-mx-2 grid">
        {drivers.map((driver) => (
          <li key={driver.id}>
            <button
              className="hover:bg-wash focus-visible:outline-ring flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left focus-visible:outline-2"
              onClick={() => onSelect(driver.id)}
              type="button"
            >
              <span className="truncate font-medium">{driver.name}</span>
              <RosterDriverStatusChip
                archived={false}
                availability={driver.availability}
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type MapLegendProps = { count: number };

/** How many drivers the map shows, and what the dots mean. */
function MapLegend({ count }: MapLegendProps) {
  return (
    <>
      <b>
        {count === 1 ? "1 driver" : `${count} drivers`}
        {" on the map"}
      </b>
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="bg-info inline-block size-[7px] rounded-full"
        />
        On a load
      </span>
      <span className="inline-flex items-center gap-1.5">
        <MapLegendDot tone="on-time" />
        Free
      </span>
      <span className="inline-flex items-center gap-1.5">
        <MapLegendDot tone="stale" />
        Request pending
      </span>
    </>
  );
}
