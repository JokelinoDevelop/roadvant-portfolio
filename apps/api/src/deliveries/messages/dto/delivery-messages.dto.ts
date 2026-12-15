import {
  DELIVERY_MESSAGE_SENDER_ROLES,
  MAX_DELIVERY_MESSAGE_LENGTH,
} from "@roadvant/shared/delivery-messages";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const DELIVERY_MESSAGES_PAGE_MAX = 100;

const DELIVERY_MESSAGES_PAGE_DEFAULT = 50;

/**
 * Keyset position: the oldest returned message. The database compares its
 * stored `(created_at, id)`, so the cursor never carries a rounded time.
 */
const deliveryMessagesCursorSchema = z.object({ id: z.uuid() });

export type DeliveryMessagesCursor = z.infer<
  typeof deliveryMessagesCursorSchema
>;

export function encodeDeliveryMessagesCursor(cursor: DeliveryMessagesCursor) {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

function decodeDeliveryMessagesCursor(value: string, ctx: z.RefinementCtx) {
  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(value, "base64url").toString("utf-8")
    );

    const cursor = deliveryMessagesCursorSchema.safeParse(decoded);

    if (cursor.success) {
      return cursor.data;
    }
  } catch {
    // Malformed base64/JSON is reported as the same validation issue below.
  }

  ctx.addIssue({ code: "custom", message: "Invalid cursor" });

  return z.NEVER;
}

export const deliveryMessagesQuerySchema = z.object({
  cursor: z
    .string()
    .max(512)
    .transform(decodeDeliveryMessagesCursor)
    .optional()
    .describe("Opaque nextCursor from the previous page, for older messages"),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(DELIVERY_MESSAGES_PAGE_MAX)
    .default(DELIVERY_MESSAGES_PAGE_DEFAULT),
});

export class DeliveryMessagesQueryDto extends createZodDto(
  deliveryMessagesQuerySchema
) {}

export type DeliveryMessagesQuery = z.infer<typeof deliveryMessagesQuerySchema>;

export const deliveryMessageSchema = z.object({
  id: z.uuid(),
  body: z.string(),
  senderRole: z.enum(DELIVERY_MESSAGE_SENDER_ROLES),
  sender: z.object({ id: z.uuid(), name: z.string() }),
  /** Whether the signed-in user sent it. */
  sentByMe: z.boolean(),
  createdAt: isoDateTimeSchema,
});

export class DeliveryMessageDto extends createZodDto(deliveryMessageSchema) {}

export type DeliveryMessageInput = z.input<typeof deliveryMessageSchema>;

export const deliveryMessagesResponseSchema = z.object({
  /** Newest first. */
  data: z.array(deliveryMessageSchema),
  nextCursor: z.string().nullable(),
  /** False once the delivery is completed or cancelled. */
  canSend: z.boolean(),
  /** The newest message the signed-in user sent that the other side has read. */
  seenMessageId: z.uuid().nullable(),
  /**
   * What the chat header names, so a client can title the thread without the
   * delivery detail (which a driver loses once the load is cancelled).
   */
  context: z.object({
    loadNumber: z.string(),
    /** The broker's company. */
    organizationName: z.string(),
    /** The driver holding the accepted request; null when there is none. */
    driverName: z.string().nullable(),
  }),
});

export class DeliveryMessagesResponseDto extends createZodDto(
  deliveryMessagesResponseSchema
) {}

export type DeliveryMessagesResponseInput = z.input<
  typeof deliveryMessagesResponseSchema
>;

export const sendDeliveryMessageSchema = z.strictObject({
  body: z.string().trim().min(1).max(MAX_DELIVERY_MESSAGE_LENGTH),
});

export class SendDeliveryMessageDto extends createZodDto(
  sendDeliveryMessageSchema
) {}

export type SendDeliveryMessage = z.infer<typeof sendDeliveryMessageSchema>;

export const markDeliveryMessagesReadSchema = z.strictObject({
  /** The newest message the reader has seen; older markers move up to it. */
  messageId: z.uuid(),
});

export class MarkDeliveryMessagesReadDto extends createZodDto(
  markDeliveryMessagesReadSchema
) {}

export const deliveryUnreadMessagesSchema = z.object({
  /** Open deliveries with unread driver messages; others are omitted. */
  data: z.array(
    z.object({
      deliveryId: z.uuid(),
      unreadCount: z.number().int().min(1),
    })
  ),
});

export class DeliveryUnreadMessagesDto extends createZodDto(
  deliveryUnreadMessagesSchema
) {}

export type DeliveryUnreadMessagesInput = z.input<
  typeof deliveryUnreadMessagesSchema
>;
