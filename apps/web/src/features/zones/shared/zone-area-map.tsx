import { DEFAULT_ARRIVAL_RADIUS_METERS } from "@roadvant/shared/geofence";
import type { GeofenceOutline, GeofenceShape } from "@roadvant/shared/geofence";
import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";

import { arrivalAreaFromForm } from "@/components/form/arrival-area/arrival-area-form";
import type { ArrivalAreaFormValues } from "@/components/form/arrival-area/arrival-area-form";
import type { MapPosition } from "@/components/map/arrival-area-geojson";
import type { MapView } from "@/components/map/place-picker.client";
import { useResolvedTheme } from "@/lib/theme/use-resolved-theme";

// MapLibre and the drawing library need WebGL and `window`; browser only, on demand.
const PlacePicker = lazy(() => import("@/components/map/place-picker.client"));

const OutlineEditor = lazy(
  () => import("@/components/map/outline-editor.client")
);

const DEFAULT_CIRCLE: GeofenceShape = {
  kind: "circle",
  radiusMeters: DEFAULT_ARRIVAL_RADIUS_METERS,
};

export type ZoneAreaValues = ArrivalAreaFormValues & {
  center: MapPosition | null;
};

type ZoneAreaMapProps = {
  values: ZoneAreaValues;
  /** Where the map starts before a place is chosen. */
  initialView: MapView;
  disabled: boolean;
  onCenterChange: (center: MapPosition | null) => void;
  onOutlineChange: (outline: GeofenceOutline | null) => void;
};

const placeholder = <div className="h-full w-full" />;

/** Once a place is chosen, an outline is drawn on its own map around it. */
export function isDrawingOutline(values: ZoneAreaValues) {
  return values.arrivalKind === "outline" && values.center !== null;
}

/**
 * The map a zone is shaped on, filling the map panel: click to place a
 * circle's centre, or the place an outline is drawn around, then draw it.
 */
export function ZoneAreaMap({
  values,
  initialView,
  disabled,
  onCenterChange,
  onOutlineChange,
}: ZoneAreaMapProps) {
  const theme = useResolvedTheme();

  return (
    // Directly inside ClientOnly, so the server bundle drops the map.
    <ClientOnly fallback={placeholder}>
      <ErrorBoundary fallback={placeholder}>
        <Suspense key={theme} fallback={placeholder}>
          {isDrawingOutline(values) && values.center ? (
            <OutlineEditor
              center={values.center}
              centerLabel="Zone"
              disabled={disabled}
              onChange={onOutlineChange}
              outline={values.arrivalOutline}
              surface={theme === "dark" ? "navy" : "page"}
            />
          ) : (
            <PlacePicker
              area={
                values.arrivalKind === "circle"
                  ? (arrivalAreaFromForm(values) ?? DEFAULT_CIRCLE)
                  : null
              }
              disabled={disabled}
              initialView={initialView}
              onChange={onCenterChange}
              position={values.center}
            />
          )}
        </Suspense>
      </ErrorBoundary>
    </ClientOnly>
  );
}
