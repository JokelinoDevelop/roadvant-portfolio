import { geofenceShapeSchema } from "@roadvant/shared/geofence";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import { organizationZoneKind } from "@/core/database/schemas";

const centerSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const createZoneSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(120),
    kind: z.enum(organizationZoneKind.enumValues),
    /** A circle around `center`, or an outline. */
    area: geofenceShapeSchema,
    /** Required for a circle; an outline's label point is computed when absent. */
    center: centerSchema.optional(),
    notifyOnEnter: z.boolean().default(false),
    notifyOnExit: z.boolean().default(false),
  })
  .refine((zone) => zone.area.kind === "outline" || zone.center !== undefined, {
    message: "A circular zone needs a center",
    path: ["center"],
  });

export class CreateZoneDto extends createZodDto(createZoneSchema) {}

export type CreateZoneInput = z.infer<typeof createZoneSchema>;

export const updateZoneSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(120).optional(),
    kind: z.enum(organizationZoneKind.enumValues).optional(),
    area: geofenceShapeSchema.optional(),
    center: centerSchema.optional(),
    notifyOnEnter: z.boolean().optional(),
    notifyOnExit: z.boolean().optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    {
      message: "Provide at least one zone field to update",
    }
  );

export class UpdateZoneDto extends createZodDto(updateZoneSchema) {}

export type UpdateZoneInput = z.infer<typeof updateZoneSchema>;

export const zoneListQuerySchema = z.object({
  includeArchived: z.stringbool().default(false),
});

export class ZoneListQueryDto extends createZodDto(zoneListQuerySchema) {}

/** A truck inside the zone now, on a load that is still open. */
const truckInsideSchema = z.object({
  deliveryId: z.uuid(),
  loadNumber: z.string(),
  truckNumber: z.string().nullable(),
  /** Null when the driver's account has no name. */
  driverName: z.string().nullable(),
  /** When the truck entered, before the visit was confirmed. */
  enteredAt: isoDateTimeSchema,
});

const zoneSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  kind: z.enum(organizationZoneKind.enumValues),
  center: centerSchema,
  area: geofenceShapeSchema,
  notifyOnEnter: z.boolean(),
  notifyOnExit: z.boolean(),
  archivedAt: isoDateTimeSchema.nullable(),
  /** Earliest arrival first; always empty for an archived zone. */
  trucksInside: z.array(truckInsideSchema),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export class ZoneResponseDto extends createZodDto(zoneSchema) {}

export type ZoneResponseInput = z.input<typeof zoneSchema>;

const zoneListResponseSchema = z.object({ data: z.array(zoneSchema) });

export class ZoneListResponseDto extends createZodDto(zoneListResponseSchema) {}

export type ZoneListResponseInput = z.input<typeof zoneListResponseSchema>;
