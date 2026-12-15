import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

/** At most this many addresses per notice; more is a mailing list, not a heads-up. */
export const MAX_CUSTOMER_NOTICE_RECIPIENTS = 5;

export const sendCustomerNoticeSchema = z.strictObject({
  recipients: z
    .array(z.email().max(254).toLowerCase())
    .min(1)
    .max(MAX_CUSTOMER_NOTICE_RECIPIENTS)
    .refine((emails) => new Set(emails).size === emails.length, {
      message: "Each recipient can be listed once",
    }),
  /** A note shown as written under the estimate. */
  message: z.string().trim().min(1).max(500).optional(),
  /** Make each recipient a live tracking link and include it in the mail. */
  includeTrackingLink: z.boolean().default(true),
  /**
   * The dispatcher's own estimate of the arrival, for a load whose truck is
   * not reporting. Ignored while there is a live estimate, which the notice
   * always states.
   */
  etaAt: z.iso.datetime().optional(),
});

export class SendCustomerNoticeDto extends createZodDto(
  sendCustomerNoticeSchema
) {}

export type SendCustomerNotice = z.infer<typeof sendCustomerNoticeSchema>;

export const sentCustomerNoticeSchema = z.object({
  notice: z.object({
    id: z.uuid(),
    sentAt: isoDateTimeSchema,
    stopId: z.uuid(),
    etaAt: isoDateTimeSchema,
    /** The addresses the mail server accepted. */
    recipients: z.array(z.email()),
  }),
  /** Addresses the mail server refused; the notice was sent to the rest. */
  failedRecipients: z.array(z.email()),
});

export class SentCustomerNoticeResponseDto extends createZodDto(
  sentCustomerNoticeSchema
) {}

export type SentCustomerNoticeInput = z.input<typeof sentCustomerNoticeSchema>;
