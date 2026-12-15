import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const driverUnreadMessagesSchema = z.object({
  /** Assignments on open deliveries with unread broker messages; others are omitted. */
  data: z.array(
    z.object({
      requestId: z.uuid(),
      deliveryId: z.uuid(),
      unreadCount: z.number().int().min(1),
    })
  ),
});

export class DriverUnreadMessagesDto extends createZodDto(
  driverUnreadMessagesSchema
) {}

export type DriverUnreadMessagesInput = z.input<
  typeof driverUnreadMessagesSchema
>;
