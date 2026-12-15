import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { driverRequestState } from "@/core/database/schemas";

/**
 * Who gets the offer: a typed email, or a roster driver of the organization,
 * who is put on the load and receives it at their saved email. Exactly one.
 */
export const sendDriverRequestSchema = z
  .object({
    email: z
      .email()
      .trim()
      .transform((value) => value.toLowerCase())
      .optional(),
    rosterDriverId: z.uuid().optional(),
    /** When the offer lapses; omitted or null never expires. Must be in the future. */
    expiresAt: z.iso.datetime().nullable().optional(),
  })
  .refine(
    (value) =>
      (value.email === undefined) !== (value.rosterDriverId === undefined),
    { message: "Send either an email or a roster driver", path: ["email"] }
  );

export type SendDriverRequestInput = z.infer<typeof sendDriverRequestSchema>;

/** The resolved recipient of a request. */
export type DriverRequestRecipient =
  | { email: string }
  | { rosterDriverId: string };

/** The recipient of a validated request body, which names exactly one. */
export function recipientOf(
  body: SendDriverRequestInput
): DriverRequestRecipient {
  if (body.rosterDriverId !== undefined) {
    return { rosterDriverId: body.rosterDriverId };
  }

  if (body.email !== undefined) {
    return { email: body.email };
  }

  throw new Error("A validated driver request names no recipient");
}

export class SendDriverRequestDto extends createZodDto(
  sendDriverRequestSchema
) {}

export const driverRequestActionResponseSchema = z.object({
  request: z
    .object({
      id: z.uuid(),
      email: z.email(),
      state: z.enum(driverRequestState.enumValues),
      emailStatus: z.string().nullable(),
    })
    .nullable(),
});

export class DriverRequestActionResponseDto extends createZodDto(
  driverRequestActionResponseSchema
) {}

export type DriverRequestActionResponseInput = z.input<
  typeof driverRequestActionResponseSchema
>;
