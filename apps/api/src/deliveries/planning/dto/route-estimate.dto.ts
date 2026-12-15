import { MAX_STOPS_PER_DELIVERY } from "@roadvant/shared/stop-limits";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const pointSchema = z
  .string()
  .regex(/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/u, "Write a point as lat,lng")
  .transform((point) => {
    const [latitude, longitude] = point.split(",").map(Number);

    return { latitude: latitude ?? 0, longitude: longitude ?? 0 };
  })
  .pipe(
    z.object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
  );

export const routeEstimateQuerySchema = z.object({
  /** The stops in order, as `lat,lng` pairs joined by `;`. */
  points: z
    .string()
    .transform((value) => value.split(";"))
    .pipe(z.array(pointSchema).min(2).max(MAX_STOPS_PER_DELIVERY)),
});

export class RouteEstimateQueryDto extends createZodDto(
  routeEstimateQuerySchema
) {}

export type RouteEstimateQuery = z.infer<typeof routeEstimateQuerySchema>;

/** `routed` by the routing provider, or `estimated` from the straight line. */
export const ROUTE_ESTIMATE_SOURCES = ["routed", "estimated"] as const;

const routeEstimateResponseSchema = z.object({
  source: z.enum(ROUTE_ESTIMATE_SOURCES),
  /** One per consecutive pair of points, in order. */
  legs: z.array(
    z.object({
      distanceMeters: z.number().int().nonnegative(),
      durationSeconds: z.number().int().nonnegative(),
    })
  ),
});

export class RouteEstimateResponseDto extends createZodDto(
  routeEstimateResponseSchema
) {}

export type RouteEstimateResponseInput = z.input<
  typeof routeEstimateResponseSchema
>;
