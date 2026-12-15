import {
  ARRIVAL_RADIUS_LIMITS,
  geofenceOutlineSchema,
} from "@roadvant/shared/geofence";
import type { GeofenceOutline, GeofenceShape } from "@roadvant/shared/geofence";
import { z } from "zod";

/**
 * Form fields for a place's arrival area: a radius in meters (blank means
 * the default circle) or an outline, which replaces the circle when set.
 */
export const arrivalAreaFormFields = {
  arrivalKind: z.enum(["circle", "outline"]),
  arrivalRadius: z
    .string()
    .trim()
    .refine((value) => {
      if (value === "") {
        return true;
      }

      const meters = Number(value);

      return (
        Number.isInteger(meters) &&
        meters >= ARRIVAL_RADIUS_LIMITS.minMeters &&
        meters <= ARRIVAL_RADIUS_LIMITS.maxMeters
      );
    }, `Enter whole meters from ${ARRIVAL_RADIUS_LIMITS.minMeters} to ${ARRIVAL_RADIUS_LIMITS.maxMeters}, or leave blank for the default`),
  arrivalOutline: geofenceOutlineSchema.nullable(),
};

export type ArrivalAreaFormValues = {
  arrivalKind: "circle" | "outline";
  arrivalRadius: string;
  arrivalOutline: GeofenceOutline | null;
};

/** For a form's `superRefine`: choosing an outline requires drawing one. */
export function checkArrivalArea(
  values: ArrivalAreaFormValues,
  ctx: z.RefinementCtx
) {
  if (values.arrivalKind === "outline" && !values.arrivalOutline) {
    ctx.addIssue({
      code: "custom",
      message: "Draw the outline on the map, or choose a circle",
      path: ["arrivalOutline"],
    });
  }
}

/** The shape the API stores for these form values (null: the default circle). */
export function arrivalAreaFromForm(
  values: ArrivalAreaFormValues
): GeofenceShape | null {
  if (values.arrivalKind === "outline") {
    return values.arrivalOutline
      ? { kind: "outline", outline: values.arrivalOutline }
      : null;
  }

  return values.arrivalRadius.trim() === ""
    ? null
    : { kind: "circle", radiusMeters: Number(values.arrivalRadius) };
}

export function arrivalAreaFormValues(
  area: GeofenceShape | null
): ArrivalAreaFormValues {
  return {
    arrivalKind: area?.kind === "outline" ? "outline" : "circle",
    arrivalRadius: area?.kind === "circle" ? String(area.radiusMeters) : "",
    arrivalOutline: area?.kind === "outline" ? area.outline : null,
  };
}
