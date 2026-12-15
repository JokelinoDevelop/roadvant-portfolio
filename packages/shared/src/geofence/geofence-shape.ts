import { z } from "zod";

/**
 * A place's arrival area as exchanged by the API and the apps: a circle around
 * the place's own position, or an outline drawn around the facility. Schema
 * only; geometry (containment, distance, validity beyond the schema) is
 * decided by the API's database.
 */

/** Radius used when a place has no arrival area of its own. */
export const DEFAULT_ARRIVAL_RADIUS_METERS = 150;

/** Smaller circles miss trucks parked at the far end of a lot; larger ones swallow neighbors. */
export const ARRIVAL_RADIUS_LIMITS = {
  minMeters: 50,
  maxMeters: 5000,
} as const;

/** An outline ring, closed (first position repeated last), as GeoJSON requires. */
export const OUTLINE_POSITION_LIMITS = { min: 4, max: 100 } as const;

/** A GeoJSON position: `[longitude, latitude]` in degrees. */
// Lengths are refinements rather than tuples or `.length()`, so the generated
// API client types a position as number[] like GeoJSON does.
export const geofencePositionSchema = z
  .array(z.number())
  .refine(
    ([longitude = 0, latitude = 0, ...rest]) =>
      rest.length === 0 &&
      longitude >= -180 &&
      longitude <= 180 &&
      latitude >= -90 &&
      latitude <= 90,
    { message: "Positions must be [longitude, latitude] on the globe" }
  );

export const geofenceOutlineSchema = z.strictObject({
  type: z.literal("Polygon"),
  /** One ring: outlines have no holes. */
  coordinates: z
    .array(
      z
        .array(geofencePositionSchema)
        .min(OUTLINE_POSITION_LIMITS.min)
        .max(OUTLINE_POSITION_LIMITS.max)
        .refine(
          (ring) => {
            const [first] = ring;
            const last = ring.at(-1);

            return (
              first !== undefined &&
              last !== undefined &&
              first[0] === last[0] &&
              first[1] === last[1]
            );
          },
          { message: "The outline must end where it starts" }
        )
    )
    .refine((rings) => rings.length === 1, {
      message: "An outline has exactly one ring",
    }),
});

export const geofenceShapeSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("circle"),
    radiusMeters: z
      .number()
      .int()
      .min(ARRIVAL_RADIUS_LIMITS.minMeters)
      .max(ARRIVAL_RADIUS_LIMITS.maxMeters),
  }),
  z.strictObject({
    kind: z.literal("outline"),
    outline: geofenceOutlineSchema,
  }),
]);

export type GeofencePosition = z.infer<typeof geofencePositionSchema>;

export type GeofenceOutline = z.infer<typeof geofenceOutlineSchema>;

export type GeofenceShape = z.infer<typeof geofenceShapeSchema>;
