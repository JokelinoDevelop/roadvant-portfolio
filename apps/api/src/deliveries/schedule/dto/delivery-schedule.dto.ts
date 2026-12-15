import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

/** The longest range one request may ask for, both days included. */
export const MAX_SCHEDULE_DAYS = 31;

const DAY_MS = 24 * 60 * 60_000;

export const deliveryScheduleQuerySchema = z
  .object({
    /** First day of the range ("2026-12-04"), on the organization's calendar. */
    from: z.iso.date(),
    /** Last day of the range, included. */
    to: z.iso.date(),
    /** Only this customer's loads. */
    customerId: z.uuid().optional(),
  })
  .refine(({ from, to }) => to >= from, {
    error: "The last day cannot be before the first.",
    path: ["to"],
  })
  .refine(
    ({ from, to }) =>
      (Date.parse(to) - Date.parse(from)) / DAY_MS < MAX_SCHEDULE_DAYS,
    {
      error: `Ask for at most ${MAX_SCHEDULE_DAYS} days.`,
      path: ["to"],
    }
  );

export class DeliveryScheduleQueryDto extends createZodDto(
  deliveryScheduleQuerySchema
) {}

export type DeliveryScheduleQuery = z.infer<typeof deliveryScheduleQuerySchema>;

const laneEndSchema = z
  .object({ city: z.string().nullable(), region: z.string().nullable() })
  .nullable();

/** Who runs the load, as the schedule places it on a row. */
const scheduleAssignmentSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("driver"),
    rosterDriverId: z.uuid(),
    /**
     * `confirmed`: the driver holds the load. `offered`: a request waits for
     * their reply. `planned`: chosen on the load, nothing sent yet.
     */
    state: z.enum(["confirmed", "offered", "planned"]),
  }),
  /** A carrier's driver, or a driver outside the roster. */
  z.object({ kind: z.literal("outside"), name: z.string().nullable() }),
  z.object({ kind: z.literal("unassigned") }),
]);

export const deliveryScheduleResponseSchema = z.object({
  /** The organization's time zone, which the days of the range follow. */
  timeZone: z.string(),
  /**
   * The schedule's rows: the organization's own drivers who can take a load,
   * and any who left the roster but ran a load in the range, by name.
   */
  drivers: z.array(z.object({ id: z.uuid(), name: z.string() })),
  /**
   * Open loads and drafts whose time on the road overlaps the range, and
   * loads completed inside it, earliest first. Loads without a dated stop
   * cannot be placed on a day and are left out.
   */
  data: z.array(
    z.object({
      id: z.uuid(),
      loadNumber: z.string(),
      status: z.enum(["draft", "awaiting_driver", "active", "completed"]),
      customer: z.object({ id: z.uuid(), name: z.string() }),
      /** First stop's place. */
      origin: laneEndSchema,
      /** Last stop's place. */
      destination: laneEndSchema,
      /** When the first stop's window opens. */
      startAt: isoDateTimeSchema,
      /**
       * When the load is off the truck: completion for a completed load, the
       * last stop's window otherwise, and never earlier than now for a load
       * that is out for a driver or on the road.
       */
      endAt: isoDateTimeSchema,
      assignment: scheduleAssignmentSchema,
      /** The board's rule that holds for the next stop, if any. */
      lateness: z.enum(["late", "running_late"]).nullable(),
    })
  ),
});

export class DeliveryScheduleResponseDto extends createZodDto(
  deliveryScheduleResponseSchema
) {}

export type DeliveryScheduleResponseInput = z.input<
  typeof deliveryScheduleResponseSchema
>;
