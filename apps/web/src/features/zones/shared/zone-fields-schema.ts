import type { CreateZoneDto } from "@roadvant/api-client";
import { DEFAULT_ARRIVAL_RADIUS_METERS } from "@roadvant/shared/geofence";
import { z } from "zod";

import {
  arrivalAreaFormFields,
  arrivalAreaFormValues,
  arrivalAreaFromForm,
  checkArrivalArea,
} from "@/components/form/arrival-area/arrival-area-form";
import type { MapPosition } from "@/components/map/arrival-area-geojson";

import type { Zone } from "../zones.types";

const ZONE_KINDS = ["yard", "rest_area", "restricted", "other"] as const;

const mapPositionSchema = z.tuple([z.number(), z.number()]);

export const zoneFieldsSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a name").max(120),
    kind: z.enum(ZONE_KINDS),
    notifyOnEnter: z.boolean(),
    notifyOnExit: z.boolean(),
    /** The circle's center, or where the outline is drawn. */
    center: mapPositionSchema.nullable(),
    ...arrivalAreaFormFields,
  })
  .superRefine((values, ctx) => {
    checkArrivalArea(values, ctx);

    if (values.arrivalKind === "circle" && !values.center) {
      ctx.addIssue({
        code: "custom",
        message: "Click the map where the zone's center is",
        path: ["center"],
      });
    }
  });

export type ZoneFieldsValues = z.input<typeof zoneFieldsSchema>;

export const emptyZoneFields: ZoneFieldsValues = {
  name: "",
  kind: "yard",
  notifyOnEnter: false,
  notifyOnExit: false,
  center: null,
  ...arrivalAreaFormValues(null),
};

export function zoneFieldsFrom(zone: Zone): ZoneFieldsValues {
  return {
    name: zone.name,
    kind: zone.kind,
    notifyOnEnter: zone.notifyOnEnter,
    notifyOnExit: zone.notifyOnExit,
    center: [zone.center.longitude, zone.center.latitude],
    ...arrivalAreaFormValues(zone.area),
  };
}

function centerOf([longitude, latitude]: MapPosition) {
  return { latitude, longitude };
}

/**
 * The API body for valid form values. A blank radius is the default circle;
 * an outline's center is left to the API, which puts it inside the outline.
 */
export function zonePayload(values: ZoneFieldsValues): CreateZoneDto {
  const parsed = zoneFieldsSchema.parse(values);

  const area = arrivalAreaFromForm(parsed) ?? {
    kind: "circle" as const,
    radiusMeters: DEFAULT_ARRIVAL_RADIUS_METERS,
  };

  const body: CreateZoneDto = {
    name: parsed.name,
    kind: parsed.kind,
    notifyOnEnter: parsed.notifyOnEnter,
    notifyOnExit: parsed.notifyOnExit,
    area,
  };

  if (area.kind === "circle" && parsed.center) {
    body.center = centerOf(parsed.center);
  }

  return body;
}
