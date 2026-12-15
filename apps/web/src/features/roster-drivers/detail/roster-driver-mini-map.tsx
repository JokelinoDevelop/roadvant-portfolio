import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense, useMemo } from "react";
import { ErrorBoundary } from "react-error-boundary";

import { useResolvedTheme } from "@/lib/theme/use-resolved-theme";
import { cn } from "@/lib/utils";

import type { PlacedRosterDriver } from "../roster-drivers.types";

// MapLibre needs WebGL and `window`: browser only, on demand.
const RosterDriversMap = lazy(() => import("../map/roster-drivers-map.client"));

function ignore() {
  // One driver, already chosen: the pin has nothing to select or mark.
}

type RosterDriverMiniMapProps = {
  driver: PlacedRosterDriver;
  className?: string;
};

/** Where one driver is, as a small map with their pin and name. */
export function RosterDriverMiniMap({
  driver,
  className,
}: RosterDriverMiniMapProps) {
  const theme = useResolvedTheme();

  // Stable while the driver is the same object, as a query's unchanged data
  // is, so a refresh that changes nothing does not redraw the pin.
  const drivers = useMemo(() => [driver], [driver]);

  const placeholder = <div className="h-full w-full" />;

  return (
    <div
      className={cn(
        "bg-map relative h-48 overflow-hidden rounded-xl",
        className
      )}
    >
      <ClientOnly fallback={placeholder}>
        <ErrorBoundary fallback={placeholder}>
          <Suspense fallback={placeholder}>
            <RosterDriversMap
              key={theme}
              compact
              drivers={drivers}
              focus={null}
              // Marked, so the pin shows the driver's name.
              highlightedId={driver.id}
              onHighlight={ignore}
              onSelect={ignore}
              onSelectGroup={ignore}
              selectedId={null}
            />
          </Suspense>
        </ErrorBoundary>
      </ClientOnly>
    </div>
  );
}
