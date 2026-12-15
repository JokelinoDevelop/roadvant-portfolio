import { DEFAULT_ARRIVAL_RADIUS_METERS } from "@roadvant/shared/geofence";
import type { GeofenceOutline, GeofenceShape } from "@roadvant/shared/geofence";
import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import type { ReactNode } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { z } from "zod";

import type { MapPosition } from "@/components/map/arrival-area-geojson";
import { FieldDescription } from "@/components/ui/field";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import { arrivalAreaFromForm } from "./arrival-area-form";
import type { ArrivalAreaFormValues } from "./arrival-area-form";

const issueSchema = z.object({ message: z.string() });

// MapLibre (and the drawing library) need WebGL and `window`; load them in the browser only, on demand.
const OutlineEditor = lazy(
  () => import("@/components/map/outline-editor.client")
);

const ArrivalAreaPreview = lazy(
  () => import("@/components/map/arrival-area-preview.client")
);

type ArrivalAreaMapProps = {
  area: GeofenceShape | null;
  center: MapPosition;
  points?: MapPosition[];
};

/** A small, client-only map of an arrival area, optionally with recorded positions. */
export function ArrivalAreaMap({ area, center, points }: ArrivalAreaMapProps) {
  const placeholder = <div className="bg-muted h-full w-full" />;

  return (
    <div className="h-48 overflow-hidden rounded-lg border">
      <ClientOnly fallback={placeholder}>
        <ErrorBoundary fallback={placeholder}>
          <Suspense fallback={placeholder}>
            <ArrivalAreaPreview area={area} center={center} points={points} />
          </Suspense>
        </ErrorBoundary>
      </ClientOnly>
    </div>
  );
}

type ArrivalAreaPreviewMapProps = {
  values: ArrivalAreaFormValues;
  /** The place's geocoded position; no map until it is known. */
  center: MapPosition | null;
};

/** The arrival area as it will be saved, on a small map around the address. */
export function ArrivalAreaPreviewMap({
  values,
  center,
}: ArrivalAreaPreviewMapProps) {
  if (!center) {
    return (
      <FieldDescription>
        The map appears once the address has been placed.
      </FieldDescription>
    );
  }

  return <ArrivalAreaMap area={arrivalAreaFromForm(values)} center={center} />;
}

export const ARRIVAL_AREA_HELP = `A truck inside this area counts as at the place. Leave blank for ${DEFAULT_ARRIVAL_RADIUS_METERS} m. For a large facility (a distribution center with a big yard), use a larger radius so trucks parked at the far end still count.`;

type ArrivalAreaControlProps = {
  values: ArrivalAreaFormValues;
  /** The place's geocoded position; maps need it. */
  center: MapPosition | null;
  disabled: boolean;
  /** The form's own radius field, shown for a circle. */
  radiusField: ReactNode;
  /** The outline field's error, when choosing an outline without drawing one. */
  outlineError: string | null;
  onKindChange: (kind: ArrivalAreaFormValues["arrivalKind"]) => void;
  onOutlineChange: (outline: GeofenceOutline | null) => void;
};

/**
 * "Arrival area": a circle with a radius, or an outline drawn around the
 * facility. The outline's validity and size are checked by the API when the
 * form is saved; its errors arrive in plain words ("The outline crosses itself").
 */
export function ArrivalAreaControl({
  values,
  center,
  disabled,
  radiusField,
  outlineError,
  onKindChange,
  onOutlineChange,
}: ArrivalAreaControlProps) {
  const placeholder = <div className="bg-muted h-64 w-full rounded-lg" />;

  return (
    <div className="grid gap-3">
      <ToggleGroup
        aria-label="Arrival area shape"
        onValueChange={(next) => {
          const [kind] = next;

          if (kind === "circle" || kind === "outline") {
            onKindChange(kind);
          }
        }}
        value={[values.arrivalKind]}
        variant="segmented"
      >
        <ToggleGroupItem disabled={disabled} value="circle">
          Circle
        </ToggleGroupItem>
        <ToggleGroupItem disabled={disabled} value="outline">
          Outline
        </ToggleGroupItem>
      </ToggleGroup>

      {values.arrivalKind === "circle" ? (
        <>
          {radiusField}
          <ArrivalAreaPreviewMap center={center} values={values} />
        </>
      ) : null}

      {values.arrivalKind === "outline" && center ? (
        <ClientOnly fallback={placeholder}>
          <ErrorBoundary fallback={placeholder}>
            <Suspense fallback={placeholder}>
              <OutlineEditor
                center={center}
                disabled={disabled}
                onChange={onOutlineChange}
                outline={values.arrivalOutline}
              />
            </Suspense>
          </ErrorBoundary>
        </ClientOnly>
      ) : null}

      {values.arrivalKind === "outline" && !center ? (
        <FieldDescription>
          An outline can be drawn once the address has been placed on the map.
        </FieldDescription>
      ) : null}

      {outlineError ? (
        <p className="text-destructive text-sm" role="alert">
          {outlineError}
        </p>
      ) : null}
    </div>
  );
}

/** A field error as text: TanStack Form keeps Zod issues or strings. */
export function errorText(error: unknown): string | null {
  if (typeof error === "string") {
    return error;
  }

  const parsed = issueSchema.safeParse(error);

  return parsed.success ? parsed.data.message : null;
}
